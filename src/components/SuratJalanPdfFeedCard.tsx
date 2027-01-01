import React, { useMemo } from 'react';
import { ArrowRight, Download, FileText, ScanLine } from 'lucide-react';
import type { NotifikasiSistem, Proyek } from '../types';
import { formatTanggal, formatWaktu } from '../utils/format';

interface SuratJalanPdfFeedCardProps {
  notifications: NotifikasiSistem[];
  proyekList: Proyek[];
  onOpenProyek?: () => void;
}

interface PdfFeedEntry {
  id: string;
  title: string;
  subtitle: string;
  timestampLabel: string;
  fileUrl: string;
  fileName: string;
  isLiveNotification: boolean;
}

export const SuratJalanPdfFeedCard: React.FC<SuratJalanPdfFeedCardProps> = ({
  notifications,
  proyekList,
  onOpenProyek,
}) => {
  const entries = useMemo<PdfFeedEntry[]>(() => {
    const list: PdfFeedEntry[] = [];
    const seenUrls = new Set<string>();

    // 1. Prioritaskan notifikasi real-time SURAT_JALAN_SCAN yang baru masuk
    for (const n of notifications || []) {
      if ((n.tipe === 'SURAT_JALAN_SCAN' || n.file_url) && n.file_url) {
        const key = `${n.file_nama || ''}_${n.file_url.slice(0, 64)}`;
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        list.push({
          id: `notif-${n.id}`,
          title: n.judul || 'Dokumen Scan Surat Jalan (PDF)',
          subtitle: n.pesan || 'Hasil scan dokumen lapangan siap diunduh.',
          timestampLabel: n.created_at ? formatWaktu(n.created_at) : 'Baru saja',
          fileUrl: n.file_url,
          fileName: n.file_nama || 'Surat_Jalan_Scan.pdf',
          isLiveNotification: true,
        });
      }
    }

    // 2. Lengkapi dari proyek di Supabase yang memiliki PDF scan Surat Jalan, Surat Reservasi, atau Daftar Material
    const sortedProyek = [...(proyekList || [])].sort((a, b) =>
      (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || '')
    );

    const pushDocEntry = (
      idSuffix: string,
      p: Proyek,
      docLabel: string,
      url: string | undefined,
      fileName: string
    ) => {
      if (!url) return;
      const key = `${fileName}_${url.slice(0, 64)}`;
      if (seenUrls.has(key)) return;
      seenUrls.add(key);
      list.push({
        id: `proyek-${p.id}-${idSuffix}`,
        title: `${docLabel} · ${p.kode_proyek} · ${p.nama_pelanggan || p.nama_proyek}`,
        subtitle: `${p.pemberi_kerja || p.klien} · ${Array.isArray(p.material_pln) ? p.material_pln.length : 0} item material tercatat`,
        timestampLabel: formatTanggal(p.updated_at || p.created_at),
        fileUrl: url,
        fileName,
        isLiveNotification: false,
      });
    };

    for (const p of sortedProyek) {
      pushDocEntry(
        'sj',
        p,
        'Surat Jalan',
        p.file_surat_jalan_url || p.file_surat_jalan,
        p.file_surat_jalan_nama || `Surat_Jalan_${p.kode_proyek}.pdf`
      );
      pushDocEntry(
        'res',
        p,
        'Surat Reservasi',
        p.file_reservasi_url || p.file_reservasi,
        p.file_reservasi_nama || `Surat_Reservasi_${p.kode_proyek}.pdf`
      );
      pushDocEntry(
        'mat',
        p,
        'Daftar Material',
        p.file_daftar_material_url,
        p.file_daftar_material_nama || `Daftar_Material_${p.kode_proyek}.pdf`
      );
    }

    return list.slice(0, 8);
  }, [notifications, proyekList]);

  if (entries.length === 0) return null;

  return (
    <section className="dark-metallic-card p-4 sm:p-5 space-y-3.5">
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/20 pb-2.5">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
            <ScanLine className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Dokumen Scan Terbaru (Surat Jalan, Reservasi &amp; Material)</span>
          </h3>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            Dokumen PDF hasil scan kamera HP/Laptop langsung masuk ke Admin Kantor &amp; Manager Teknik.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="font-mono-num font-extrabold text-sm dark-metallic-number">
            {entries.length}
          </span>
          {onOpenProyek && (
            <button
              type="button"
              onClick={onOpenProyek}
              className="btn-neu min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-extrabold text-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Penambahan Pekerjaan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3">
        {entries.map((item) => (
          <article
            key={item.id}
            className="neu-inset rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3 border border-slate-400/15"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                  <h4 className="text-xs sm:text-sm font-extrabold text-[#F8FAFC] truncate">
                    {item.title}
                  </h4>
                </div>
                {item.isLiveNotification && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shrink-0">
                    Baru Masuk
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#CBD5E1] leading-relaxed">{item.subtitle}</p>
              <p className="text-[10px] font-mono-num text-[#94A3B8]">
                {item.fileName} · {item.timestampLabel}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-600/25">
              <a
                href={item.fileUrl}
                target="_blank"
                rel="noreferrer"
                download={item.fileName}
                className="btn-silver-neu-3d min-h-[36px] px-3.5 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Unduh PDF Dokumen</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
