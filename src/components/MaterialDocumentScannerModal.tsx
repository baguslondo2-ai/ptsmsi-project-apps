import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Send,
  SwitchCamera,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  MATERIAL_PLN_STATUS_LIST,
  type MaterialPlnRow,
  type MaterialPlnStatus,
  type Proyek,
  type ScanDocumentType,
  type UserProfile,
} from '../types';
import {
  buildScannedDocumentPdfDataUrl,
  runSmartOcrOnImageDataUrl,
  type ExtractedMaterialItem,
} from '../utils/materialDocumentOcr';

interface MaterialDocumentScannerModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  user: UserProfile;
  proyekList: Proyek[];
  selectedKategori: string;
  selectedCustomerName?: string;
  initialTargetJobId?: string | 'NEW_FORM';
  initialDocType?: ScanDocumentType;
  onApplyToNewForm: (payload: {
    docType: ScanDocumentType;
    materials: ExtractedMaterialItem[];
    pdfDataUrl: string;
    pdfFileName: string;
  }) => void;
  onJobSynced: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface EditableRow extends ExtractedMaterialItem {
  id: string;
}

const DOC_TYPE_OPTIONS: ReadonlyArray<{
  id: ScanDocumentType;
  label: string;
  shortDesc: string;
  pdfTitle: string;
  filePrefix: string;
  ocrHint: string;
}> = [
  {
    id: 'surat_jalan',
    label: 'Surat Jalan',
    shortDesc: 'Ekstrak material & simpan PDF otomatis ke lampiran Surat Jalan.',
    pdfTitle: 'Dokumen Scan Surat Jalan & Material',
    filePrefix: 'Surat_Jalan',
    ocrHint: 'Surat Jalan pengiriman material',
  },
  {
    id: 'surat_reservasi',
    label: 'Surat Reservasi',
    shortDesc: 'Ekstrak material & simpan PDF otomatis ke lampiran Surat Reservasi.',
    pdfTitle: 'Dokumen Scan Surat Reservasi & Material',
    filePrefix: 'Surat_Reservasi',
    ocrHint: 'Surat Reservasi material PLN / gudang',
  },
  {
    id: 'daftar_material',
    label: 'Daftar Material',
    shortDesc: 'Ekstrak nama material & jumlah langsung ke Tabel Material Editable.',
    pdfTitle: 'Dokumen Scan Daftar Material',
    filePrefix: 'Daftar_Material',
    ocrHint: 'Daftar tabel kebutuhan material pekerjaan',
  },
];

function makeRow(nama = '', jumlah = '', status: MaterialPlnStatus = 'Tersedia'): EditableRow {
  return {
    id: `scan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    nama_material: nama,
    jumlah,
    status_barang: status,
  };
}

function compressDataUrlImage(dataUrl: string, maxWidth = 1280): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        resolve(dataUrl);
      }
    };
    img.src = dataUrl;
  });
}

function unlockPageBodyScroll(): void {
  if (typeof document === 'undefined') return;
  document.body.style.overflow = '';
  document.body.style.overflowY = '';
  document.body.style.position = '';
  document.body.style.touchAction = '';
  document.documentElement.style.overflow = '';
  document.documentElement.style.overflowY = '';
}

export const MaterialDocumentScannerModal: React.FC<MaterialDocumentScannerModalProps> = ({
  open,
  onClose,
  token,
  user,
  proyekList,
  selectedKategori,
  selectedCustomerName,
  initialTargetJobId = 'NEW_FORM',
  initialDocType = 'surat_jalan',
  onApplyToNewForm,
  onJobSynced,
  onNotify,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadFallbackRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const ocrResultSectionRef = useRef<HTMLDivElement | null>(null);

  const [docType, setDocType] = useState<ScanDocumentType>(initialDocType);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [capturedImageUrl, setCapturedImageUrl] = useState<string>('');
  const [scanningOcr, setScanningOcr] = useState(false);
  const [ocrSourceLabel, setOcrSourceLabel] = useState<string>('');
  const [rows, setRows] = useState<EditableRow[]>([]);

  const [pdfDataUrl, setPdfDataUrl] = useState<string>('');
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [targetJobId, setTargetJobId] = useState<string>(initialTargetJobId || 'NEW_FORM');
  const [submitting, setSubmitting] = useState(false);

  const docMeta = useMemo(
    () => DOC_TYPE_OPTIONS.find((opt) => opt.id === docType) || DOC_TYPE_OPTIONS[0],
    [docType]
  );

  useEffect(() => {
    if (open) {
      setTargetJobId(initialTargetJobId || 'NEW_FORM');
      setDocType(initialDocType || 'surat_jalan');
      unlockPageBodyScroll();
    } else {
      unlockPageBodyScroll();
    }
    return () => {
      unlockPageBodyScroll();
    };
  }, [open, initialTargetJobId, initialDocType]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    unlockPageBodyScroll();
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Perangkat/browser tidak mendukung akses kamera langsung. Gunakan tombol Upload Foto Dokumen.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1600 },
            height: { ideal: 1200 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setCameraReady(true);
        }
      } catch (err) {
        const msg = (err as Error)?.message || '';
        setCameraError(
          msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')
            ? 'Izin kamera ditolak browser. Gunakan tombol Upload Foto Dokumen di bawah.'
            : 'Kamera tidak terdeteksi atau sedang dipakai aplikasi lain. Gunakan Upload Foto Dokumen.'
        );
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    if (!capturedImageUrl) {
      void startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, capturedImageUrl, facingMode, startCamera, stopCamera]);

  // Pastikan setelah hasil scan & OCR selesai, body scroll terbuka dan layar otomatis scroll halus ke hasil tabel material + tombol simpan
  useEffect(() => {
    if (!open || !capturedImageUrl || scanningOcr) return;
    unlockPageBodyScroll();
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const container = scrollContainerRef.current;
        const target = ocrResultSectionRef.current;
        if (container && target) {
          const offsetTop = Math.max(0, target.offsetTop - 16);
          container.scrollTo({ top: offsetTop, behavior: 'smooth' });
        }
      });
    });
    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [open, capturedImageUrl, scanningOcr]);

  const selectedJob = useMemo(
    () => proyekList.find((p) => p.id === targetJobId) || null,
    [proyekList, targetJobId]
  );

  const processCapturedImage = useCallback(
    async (rawDataUrl: string) => {
      stopCamera();
      setScanningOcr(true);
      setOcrSourceLabel('');
      try {
        const compressed = await compressDataUrlImage(rawDataUrl, 1280);
        setCapturedImageUrl(compressed);

        const ocrRes = await runSmartOcrOnImageDataUrl(
          compressed,
          `${docMeta.ocrHint} (${selectedKategori})`
        );

        const parsedRows: EditableRow[] =
          ocrRes.items.length > 0
            ? ocrRes.items.map((item) =>
                makeRow(item.nama_material, item.jumlah, item.status_barang || 'Tersedia')
              )
            : [makeRow('', '', 'Tersedia')];

        setRows(parsedRows);
        setOcrSourceLabel(
          ocrRes.items.length > 0
            ? `${ocrRes.items.length} baris material terdeteksi dari ${docMeta.label} (${ocrRes.source === 'gemini' ? 'Smart AI OCR' : 'OCR Perangkat'})`
            : `Belum ada baris otomatis terbaca pada ${docMeta.label} — silakan tambah atau lengkapi tabel secara manual.`
        );

        const cleanMaterials = parsedRows
          .filter((r) => r.nama_material.trim() || r.jumlah.trim())
          .map(({ nama_material, jumlah, status_barang }) => ({
            nama_material: nama_material.trim(),
            jumlah: jumlah.trim() || '1 unit',
            status_barang,
          }));

        const customerLabel =
          selectedJob?.nama_pelanggan ||
          selectedJob?.nama_proyek ||
          selectedCustomerName ||
          selectedKategori;

        const pdf = await buildScannedDocumentPdfDataUrl({
          imageDataUrl: compressed,
          title: docMeta.pdfTitle,
          subtitle: `${docMeta.label} · ${selectedKategori}`,
          customerName: customerLabel,
          senderName: user.nama_lengkap,
          materials: cleanMaterials,
          fileNamePrefix: docMeta.filePrefix,
        });
        setPdfDataUrl(pdf.pdfDataUrl);
        setPdfFileName(pdf.fileName);
      } catch (err) {
        onNotify((err as Error).message || 'Gagal memproses hasil scan dokumen.', 'error');
      } finally {
        setScanningOcr(false);
        unlockPageBodyScroll();
      }
    },
    [stopCamera, docMeta, selectedKategori, selectedJob, selectedCustomerName, user.nama_lengkap, onNotify]
  );

  const handleCaptureFromVideo = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      onNotify('Kamera belum siap. Tunggu 1 detik atau gunakan Upload Foto.', 'error');
      return;
    }
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    void processCapturedImage(dataUrl);
  };

  const handleUploadFallback = async (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) void processCapturedImage(result);
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedImageUrl('');
    setPdfDataUrl('');
    setPdfFileName('');
    setRows([]);
    setOcrSourceLabel('');
    unlockPageBodyScroll();
  };

  const rebuildPdfWithLatestRows = useCallback(
    async (overrideType?: ScanDocumentType): Promise<{ pdfDataUrl: string; fileName: string }> => {
      const activeMeta =
        DOC_TYPE_OPTIONS.find((opt) => opt.id === (overrideType || docType)) || DOC_TYPE_OPTIONS[0];
      const cleanMaterials = rows
        .filter((r) => r.nama_material.trim() || r.jumlah.trim())
        .map(({ nama_material, jumlah, status_barang }) => ({
          nama_material: nama_material.trim(),
          jumlah: jumlah.trim() || '1 unit',
          status_barang,
        }));
      const customerLabel =
        selectedJob?.nama_pelanggan ||
        selectedJob?.nama_proyek ||
        selectedCustomerName ||
        selectedKategori;
      const rebuilt = await buildScannedDocumentPdfDataUrl({
        imageDataUrl: capturedImageUrl,
        title: activeMeta.pdfTitle,
        subtitle: `${activeMeta.label} · ${selectedKategori}`,
        customerName: customerLabel,
        senderName: user.nama_lengkap,
        materials: cleanMaterials,
        fileNamePrefix: activeMeta.filePrefix,
      });
      setPdfDataUrl(rebuilt.pdfDataUrl);
      setPdfFileName(rebuilt.fileName);
      return rebuilt;
    },
    [docType, rows, selectedJob, selectedCustomerName, selectedKategori, user.nama_lengkap, capturedImageUrl]
  );

  const handleSwitchDocType = (nextType: ScanDocumentType) => {
    setDocType(nextType);
    if (capturedImageUrl && !scanningOcr) {
      void rebuildPdfWithLatestRows(nextType);
    }
  };

  const handleConfirmAndSend = async () => {
    if (!capturedImageUrl) return;
    setSubmitting(true);
    try {
      const finalPdf = await rebuildPdfWithLatestRows(docType);
      const validMaterials = rows
        .filter((r) => r.nama_material.trim() || r.jumlah.trim())
        .map(({ nama_material, jumlah, status_barang }) => ({
          nama_material: nama_material.trim(),
          jumlah: jumlah.trim() || '1 unit',
          status_barang,
        }));

      if (targetJobId === 'NEW_FORM' || !selectedJob) {
        onApplyToNewForm({
          docType,
          materials: validMaterials,
          pdfDataUrl: finalPdf.pdfDataUrl,
          pdfFileName: finalPdf.fileName,
        });
        onNotify(
          `Scan ${docMeta.label} ("${finalPdf.fileName}") & ${validMaterials.length} baris material masuk ke Form. Klik "Simpan Pekerjaan" untuk mengirim real-time ke Admin Kantor & Manager Teknik.`
        );
        handleRetake();
        onClose();
        return;
      }

      // Langsung lampirkan ke pekerjaan tersimpan & kirim real-time ke Admin Kantor + Manager Teknik
      const existingMats: MaterialPlnRow[] = Array.isArray(selectedJob.material_pln)
        ? selectedJob.material_pln
        : [];
      const mergedMaterials: MaterialPlnRow[] = [...existingMats];
      for (const m of validMaterials) {
        if (!m.nama_material) continue;
        const already = mergedMaterials.some(
          (ex) =>
            ex.nama_material.trim().toLowerCase() === m.nama_material.toLowerCase() &&
            ex.jumlah.trim().toLowerCase() === m.jumlah.toLowerCase()
        );
        if (!already) {
          mergedMaterials.push({
            id: `mat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            nama_material: m.nama_material,
            jumlah: m.jumlah,
            status_barang: m.status_barang,
          });
        }
      }

      const patchBody: Record<string, unknown> = {
        material_pln: mergedMaterials,
        notify_scanned_doc: true,
        scan_doc_type: docType,
      };

      if (docType === 'surat_jalan') {
        patchBody.file_surat_jalan_url = finalPdf.pdfDataUrl;
        patchBody.file_surat_jalan = finalPdf.pdfDataUrl;
        patchBody.file_surat_jalan_nama = finalPdf.fileName;
        patchBody.notify_surat_jalan = true;
      } else if (docType === 'surat_reservasi') {
        patchBody.file_reservasi_url = finalPdf.pdfDataUrl;
        patchBody.file_reservasi = finalPdf.pdfDataUrl;
        patchBody.file_reservasi_nama = finalPdf.fileName;
      } else {
        patchBody.file_daftar_material_url = finalPdf.pdfDataUrl;
        patchBody.file_daftar_material_nama = finalPdf.fileName;
      }

      await apiFetch<Proyek>(`/api/proyek/${selectedJob.id}/teknis`, {
        method: 'PATCH',
        token,
        body: patchBody,
      });

      window.dispatchEvent(new CustomEvent('ptsmsi-sync-request'));
      await onJobSynced();
      onNotify(
        `Dokumen PDF ${docMeta.label} ("${finalPdf.fileName}") & ${validMaterials.length} baris material berhasil dikirim real-time ke Admin Kantor & Manager Teknik!`
      );
      handleRetake();
      onClose();
    } catch (err) {
      onNotify((err as Error).message || `Gagal mengirim PDF ${docMeta.label}.`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto overscroll-contain touch-pan-y"
      style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      onClick={() => {
        if (!submitting) {
          unlockPageBodyScroll();
          onClose();
        }
      }}
    >
      <div
        className="dark-metallic-card w-full max-w-3xl flex flex-col max-h-[90dvh] border border-slate-400/25 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal Tetap Ringkas */}
        <div className="relative z-10 shrink-0 flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 border-b border-slate-400/15">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Scan Dokumen (Surat Jalan, Reservasi &amp; Material)</span>
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              Pilih jenis dokumen di bawah. Sistem membaca tulisan (OCR) ke tabel material &amp; mengonversi hasil scan menjadi PDF real-time ke Admin Kantor &amp; Manager Teknik.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              unlockPageBodyScroll();
              onClose();
            }}
            disabled={submitting}
            className="btn-neu p-2 !rounded-xl shrink-0 cursor-pointer"
            aria-label="Tutup scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wadah Scroll Utama Modal (HP & Laptop mulus di-scroll dengan jari/mouse) */}
        <div
          ref={scrollContainerRef}
          className="relative z-10 flex-1 min-h-0 max-h-[90dvh] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-4 sm:p-6 space-y-4"
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
        >
          {/* 3 Tombol Pilihan Jenis Dokumen */}
          <div className="neu-inset rounded-2xl p-3 space-y-2 border border-slate-500/30">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8] block">
              Pilih Jenis Dokumen Yang Di-Scan
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {DOC_TYPE_OPTIONS.map((opt) => {
                const active = docType === opt.id;
                const IconComp =
                  opt.id === 'surat_jalan'
                    ? FileText
                    : opt.id === 'surat_reservasi'
                      ? FileCheck2
                      : ClipboardList;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={scanningOcr || submitting}
                    onClick={() => handleSwitchDocType(opt.id)}
                    className={`min-h-[42px] px-3.5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                      active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-emerald-300/90 font-semibold">{docMeta.shortDesc}</p>
          </div>

          {/* Mode 1: Kamera Live dengan Bingkai Dokumen */}
          {!capturedImageUrl ? (
            <div className="space-y-4">
              <div className="relative w-full aspect-[3/4] sm:aspect-[16/10] max-h-[46dvh] rounded-2xl overflow-hidden bg-slate-950 border border-slate-600/50 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                />

                {/* Bingkai Panduan Dokumen */}
                {cameraReady && (
                  <div className="pointer-events-none absolute inset-4 sm:inset-6 border-2 border-dashed border-emerald-400/65 rounded-xl flex flex-col justify-between p-3">
                    <div className="flex justify-between">
                      <span className="w-5 h-5 border-t-2 border-l-2 border-emerald-300 rounded-tl-md" />
                      <span className="w-5 h-5 border-t-2 border-r-2 border-emerald-300 rounded-tr-md" />
                    </div>
                    <div className="self-center px-3 py-1 rounded-full bg-slate-950/75 border border-emerald-400/40 text-[10px] font-bold text-emerald-200">
                      Posisikan {docMeta.label} di dalam bingkai
                    </div>
                    <div className="flex justify-between">
                      <span className="w-5 h-5 border-b-2 border-l-2 border-emerald-300 rounded-bl-md" />
                      <span className="w-5 h-5 border-b-2 border-r-2 border-emerald-300 rounded-br-md" />
                    </div>
                  </div>
                )}

                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#94A3B8]">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                    <span>Menyalakan kamera perangkat...</span>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center gap-3">
                    <Camera className="w-8 h-8 text-amber-300" />
                    <p className="text-xs text-[#CBD5E1] max-w-sm leading-relaxed">{cameraError}</p>
                  </div>
                )}
              </div>

              <input
                ref={uploadFallbackRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  void handleUploadFallback(e.target.files?.[0]);
                  e.currentTarget.value = '';
                }}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  className="btn-neu min-h-[44px] px-4 py-2 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <SwitchCamera className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>{facingMode === 'environment' ? 'Kamera Depan' : 'Kamera Belakang'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCaptureFromVideo}
                  disabled={!cameraReady}
                  className="btn-silver-neu-3d min-h-[44px] px-5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Ambil Foto &amp; Scan OCR</span>
                </button>

                <button
                  type="button"
                  onClick={() => uploadFallbackRef.current?.click()}
                  className="btn-neu min-h-[44px] px-4 py-2 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Upload Foto Dokumen</span>
                </button>
              </div>
            </div>
          ) : (
            /* Mode 2: Hasil Scan, Tabel OCR Editable, & Konversi PDF */
            <div className="space-y-4 pb-2">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                {/* Preview Foto Scan */}
                <div className="md:col-span-5 neu-inset rounded-2xl p-3 space-y-2.5 border border-slate-600/35">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-[#E2E8F0]">
                      Hasil Foto · {docMeta.label}
                    </span>
                    <button
                      type="button"
                      onClick={handleRetake}
                      disabled={scanningOcr || submitting}
                      className="text-[11px] font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Foto Ulang</span>
                    </button>
                  </div>
                  <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-700/60 max-h-52 flex items-center justify-center">
                    <img
                      src={capturedImageUrl}
                      alt={`Preview Hasil Scan ${docMeta.label}`}
                      className="max-h-52 w-auto object-contain"
                    />
                  </div>
                  {pdfDataUrl && (
                    <a
                      href={pdfDataUrl}
                      download={pdfFileName || `${docMeta.filePrefix}_Scan.pdf`}
                      className="btn-neu w-full min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 text-emerald-300 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Pratinjau / Unduh PDF</span>
                    </a>
                  )}
                </div>

                {/* Hasil Ekstraksi OCR & Pilihan Target */}
                <div className="md:col-span-7 space-y-3">
                  {scanningOcr ? (
                    <div className="neu-inset rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-2.5">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                      <p className="text-xs font-bold text-[#F8FAFC]">
                        Menjalankan OCR &amp; Konversi ke PDF {docMeta.label}...
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        Mengekstrak daftar nama material &amp; satuan dari gambar.
                      </p>
                    </div>
                  ) : (
                    <>
                      {ocrSourceLabel && (
                        <div className="neu-inset rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] text-[#CBD5E1]">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>{ocrSourceLabel}</span>
                        </div>
                      )}

                      {/* Target Pengiriman PDF */}
                      <div className="neu-inset rounded-xl p-3 space-y-1.5 border border-slate-600/35">
                        <label className="text-[11px] font-extrabold text-[#E2E8F0] flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-amber-300" />
                          <span>Tujuan Pengiriman PDF &amp; Material</span>
                        </label>
                        <select
                          value={targetJobId}
                          onChange={(e) => setTargetJobId(e.target.value)}
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-600/50 text-xs font-bold text-[#F8FAFC] outline-none cursor-pointer"
                        >
                          <option value="NEW_FORM">
                            Lampirkan ke Form Pekerjaan Baru (Isi Otomatis Tabel Material)
                          </option>
                          {proyekList.map((p) => (
                            <option key={p.id} value={p.id}>
                              Kirim Langsung ke: {p.kode_proyek} · {p.nama_pelanggan || p.nama_proyek}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Tabel Material Hasil OCR (Editable — tanpa nested vertical scroll agar jari bebas scroll modal) */}
              {!scanningOcr && (
                <div
                  ref={ocrResultSectionRef}
                  className="neu-inset rounded-2xl p-3.5 space-y-3 border border-slate-600/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#F8FAFC]">
                      Hasil Ekstraksi Material · {docMeta.label} (
                      <span className="dark-metallic-number font-mono-num">{rows.length}</span> Baris · Bisa Diedit)
                    </span>
                    <button
                      type="button"
                      onClick={() => setRows((prev) => [...prev, makeRow('', '', 'Tersedia')])}
                      className="btn-neu min-h-[32px] px-2.5 py-1 !rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Baris</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto touch-pan-x">
                    <table className="w-full min-w-[460px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-600/35 text-[10px] font-extrabold uppercase text-[#94A3B8]">
                          <th className="py-1.5 px-2 w-8 text-center">#</th>
                          <th className="py-1.5 px-2">Nama Material</th>
                          <th className="py-1.5 px-2 w-32">Jumlah / Satuan</th>
                          <th className="py-1.5 px-2 w-40">Status</th>
                          <th className="py-1.5 px-2 w-10 text-center">Hapus</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, idx) => (
                          <tr key={r.id} className="border-b border-slate-700/25 last:border-b-0">
                            <td className="py-1.5 px-2 text-center font-mono-num text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-1.5">
                              <input
                                value={r.nama_material}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((x) =>
                                      x.id === r.id ? { ...x, nama_material: e.target.value } : x
                                    )
                                  )
                                }
                                placeholder="Nama material..."
                                className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <input
                                value={r.jumlah}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((x) =>
                                      x.id === r.id ? { ...x, jumlah: e.target.value } : x
                                    )
                                  )
                                }
                                placeholder="120 m / 2 unit"
                                className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-600/40 text-xs font-mono-num text-[#F8FAFC] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <select
                                value={r.status_barang}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((x) =>
                                      x.id === r.id
                                        ? { ...x, status_barang: e.target.value as MaterialPlnStatus }
                                        : x
                                    )
                                  )
                                }
                                className="w-full min-h-[36px] px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                              >
                                {MATERIAL_PLN_STATUS_LIST.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1.5 px-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.length <= 1
                                      ? [makeRow('', '', 'Tersedia')]
                                      : prev.filter((x) => x.id !== r.id)
                                  )
                                }
                                className="p-1.5 text-rose-400 hover:bg-rose-500/15 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Footer Aksi */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-400/15">
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={scanningOcr || submitting}
                  className="btn-neu min-h-[44px] px-4 py-2 !rounded-xl text-xs font-bold cursor-pointer"
                >
                  Scan Ulang
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmAndSend()}
                  disabled={scanningOcr || submitting}
                  className="btn-silver-neu-3d min-h-[44px] px-5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Send className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {submitting
                      ? 'Mengirim PDF Real-Time...'
                      : targetJobId === 'NEW_FORM'
                        ? docType === 'surat_jalan'
                          ? 'Simpan Material & Lampirkan PDF Surat Jalan'
                          : docType === 'surat_reservasi'
                            ? 'Simpan Material & Lampirkan PDF Reservasi'
                            : 'Masukkan ke Tabel Material & Siapkan PDF'
                        : `Simpan PDF ${docMeta.label} & Kirim ke Admin Kantor / Manager Teknik`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
