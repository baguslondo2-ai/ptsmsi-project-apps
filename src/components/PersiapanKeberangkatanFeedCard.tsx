import React from 'react';
import {
  ArrowRight,
  Clock,
  FileSpreadsheet,
  FileText,
  HardHat,
  Package,
  Printer,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { ROLE_LABELS, type PersiapanKeberangkatan } from '../types';
import { formatTanggal } from '../utils/format';

interface PersiapanKeberangkatanFeedCardProps {
  items: PersiapanKeberangkatan[];
  maxItems?: number;
  title?: string;
  subtitle?: string;
  onOpenAll?: () => void;
  onExportWord?: () => void;
  onExportPdf?: () => void;
  onExportExcel?: () => void;
}

export const PersiapanKeberangkatanFeedCard: React.FC<PersiapanKeberangkatanFeedCardProps> = ({
  items,
  maxItems = 4,
  title = 'Laporan Persiapan Keberangkatan (Laden)',
  subtitle = 'Tersinkronisasi real-time: proyek tujuan, Mandor, Driver, Laden, karyawan, material & alat',
  onOpenAll,
  onExportWord,
  onExportPdf,
  onExportExcel,
}) => {
  const visible = (items || []).slice(0, maxItems);

  return (
    <section className="dark-metallic-card p-4 sm:p-5 space-y-3.5">
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/20 pb-2.5">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
            <Truck className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="font-mono-num font-extrabold text-sm dark-metallic-number">
            {items.length}
          </span>
          {onExportWord && (
            <button
              type="button"
              onClick={onExportWord}
              className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Word</span>
            </button>
          )}
          {onExportPdf && (
            <button
              type="button"
              onClick={onExportPdf}
              className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>PDF</span>
            </button>
          )}
          {onExportExcel && (
            <button
              type="button"
              onClick={onExportExcel}
              className="btn-silver-neu-3d min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Excel (.XLSX)</span>
            </button>
          )}
          {onOpenAll && (
            <button
              type="button"
              onClick={onOpenAll}
              className="btn-neu min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-extrabold text-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="relative z-10 neu-inset rounded-2xl p-5 text-center text-xs text-[#94A3B8]">
          Belum ada laporan persiapan keberangkatan masuk dari akun Laden.
        </div>
      ) : (
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.map((item) => (
            <article
              key={item.id}
              className="neu-inset rounded-2xl p-3.5 sm:p-4 space-y-2.5 border border-slate-400/15"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  {item.pemberi_kerja && (
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                      {item.pemberi_kerja}
                    </p>
                  )}
                  <h4 className="text-xs sm:text-sm font-extrabold text-[#F8FAFC] break-words">
                    {item.nama_proyek}
                  </h4>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-bold text-[#94A3B8] shrink-0">
                  <Clock className="w-3 h-3" />
                  {formatTanggal(item.tanggal)} · {item.waktu}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-200 min-w-0">
                  <HardHat className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">
                    Mandor: <strong className="text-[#F8FAFC]">{item.mandor_nama}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-200 min-w-0">
                  <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    Driver: <strong className="text-[#F8FAFC]">{item.driver_nama}</strong>
                    {item.nama_armada && item.nama_armada !== '-' ? ` (${item.nama_armada})` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-200 min-w-0">
                  <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">
                    Laden: <strong className="text-[#F8FAFC]">{item.laden_nama || item.pelapor_nama}</strong>
                  </span>
                </div>
              </div>

              {item.karyawan_list.length > 0 && (
                <div className="flex items-start gap-1.5 text-[11px] text-[#CBD5E1]">
                  <Users className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                  <span className="break-words">
                    Tim ({item.karyawan_list.length}): {item.karyawan_list.join(', ')}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#CBD5E1]">
                <span className="inline-flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-emerald-400" />
                  Material:{' '}
                  <strong className="font-mono-num dark-metallic-number">
                    {item.material_list.length}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wrench className="w-3.5 h-3.5 text-amber-300" />
                  Alat:{' '}
                  <strong className="font-mono-num dark-metallic-number">
                    {item.alat_list.length}
                  </strong>
                </span>
              </div>

              <div className="text-[10px] text-[#94A3B8] pt-1.5 border-t border-slate-400/15">
                Pelapor: <strong className="text-[#F8FAFC]">{item.pelapor_nama}</strong> (
                {ROLE_LABELS[item.pelapor_role] || item.pelapor_role})
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
