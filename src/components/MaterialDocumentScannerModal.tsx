import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckCircle2,
  Download,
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
  onApplyToNewForm: (payload: {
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

export const MaterialDocumentScannerModal: React.FC<MaterialDocumentScannerModalProps> = ({
  open,
  onClose,
  token,
  user,
  proyekList,
  selectedKategori,
  selectedCustomerName,
  initialTargetJobId = 'NEW_FORM',
  onApplyToNewForm,
  onJobSynced,
  onNotify,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadFallbackRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    if (open) {
      setTargetJobId(initialTargetJobId || 'NEW_FORM');
    }
  }, [open, initialTargetJobId]);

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
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Perangkat/browser tidak mendukung akses kamera langsung. Gunakan tombol Upload Foto Dokumen.');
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

  const selectedJob = useMemo(
    () => proyekList.find((p) => p.id === targetJobId) || null,
    [proyekList, targetJobId]
  );

  const processCapturedImage = useCallback(
    async (rawDataUrl: string) => {
      setScanningOcr(true);
      setOcrSourceLabel('');
      try {
        const compressed = await compressDataUrlImage(rawDataUrl, 1280);
        setCapturedImageUrl(compressed);

        const ocrRes = await runSmartOcrOnImageDataUrl(
          compressed,
          `Surat Jalan / Daftar Material (${selectedKategori})`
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
            ? `${ocrRes.items.length} baris material terdeteksi (${ocrRes.source === 'gemini' ? 'Smart AI OCR' : 'OCR Perangkat'})`
            : 'Belum ada baris otomatis terbaca — silakan tambah atau lengkapi tabel secara manual.'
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
          title: 'Dokumen Scan Surat Jalan & Material',
          subtitle: selectedKategori,
          customerName: customerLabel,
          senderName: user.nama_lengkap,
          materials: cleanMaterials,
          fileNamePrefix: 'Surat_Jalan',
        });
        setPdfDataUrl(pdf.pdfDataUrl);
        setPdfFileName(pdf.fileName);
      } catch (err) {
        onNotify((err as Error).message || 'Gagal memproses hasil scan dokumen.', 'error');
      } finally {
        setScanningOcr(false);
      }
    },
    [selectedKategori, selectedJob, selectedCustomerName, user.nama_lengkap, onNotify]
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
  };

  const rebuildPdfWithLatestRows = async (): Promise<{ pdfDataUrl: string; fileName: string }> => {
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
      title: 'Dokumen Scan Surat Jalan & Material',
      subtitle: selectedKategori,
      customerName: customerLabel,
      senderName: user.nama_lengkap,
      materials: cleanMaterials,
      fileNamePrefix: 'Surat_Jalan',
    });
    setPdfDataUrl(rebuilt.pdfDataUrl);
    setPdfFileName(rebuilt.fileName);
    return rebuilt;
  };

  const handleConfirmAndSend = async () => {
    if (!capturedImageUrl) return;
    setSubmitting(true);
    try {
      const finalPdf = await rebuildPdfWithLatestRows();
      const validMaterials = rows
        .filter((r) => r.nama_material.trim() || r.jumlah.trim())
        .map(({ nama_material, jumlah, status_barang }) => ({
          nama_material: nama_material.trim(),
          jumlah: jumlah.trim() || '1 unit',
          status_barang,
        }));

      if (targetJobId === 'NEW_FORM' || !selectedJob) {
        onApplyToNewForm({
          materials: validMaterials,
          pdfDataUrl: finalPdf.pdfDataUrl,
          pdfFileName: finalPdf.fileName,
        });
        onNotify(
          `Scan PDF "${finalPdf.fileName}" & ${validMaterials.length} baris material masuk ke Form. Klik "Simpan Pekerjaan" untuk mengirim ke Admin Kantor & Manager Teknik.`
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

      await apiFetch<Proyek>(`/api/proyek/${selectedJob.id}/teknis`, {
        method: 'PATCH',
        token,
        body: {
          file_surat_jalan_url: finalPdf.pdfDataUrl,
          file_surat_jalan: finalPdf.pdfDataUrl,
          file_surat_jalan_nama: finalPdf.fileName,
          material_pln: mergedMaterials,
          notify_surat_jalan: true,
        },
      });

      window.dispatchEvent(new CustomEvent('ptsmsi-sync-request'));
      await onJobSynced();
      onNotify(
        `Dokumen PDF "${finalPdf.fileName}" berhasil dikirim real-time ke Admin Kantor & Manager Teknik!`
      );
      handleRetake();
      onClose();
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengirim PDF Surat Jalan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="dark-metallic-card w-full max-w-3xl max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-4 border border-slate-400/25"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="relative z-10 flex items-start justify-between gap-3 pb-3 border-b border-slate-400/15">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Scan Dokumen / Surat Jalan (Kamera HP &amp; Laptop)</span>
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              Arahkan kamera ke Surat Jalan atau daftar material. Sistem otomatis mengekstrak nama &amp; jumlah material serta membuat file PDF siap kirim ke Admin Kantor &amp; Manager Teknik.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn-neu p-2 !rounded-xl shrink-0 cursor-pointer"
            aria-label="Tutup scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode 1: Kamera Live dengan Bingkai Dokumen */}
        {!capturedImageUrl ? (
          <div className="relative z-10 space-y-4">
            <div className="relative w-full aspect-[3/4] sm:aspect-[16/10] max-h-[54vh] rounded-2xl overflow-hidden bg-slate-950 border border-slate-600/50 flex items-center justify-center">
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
                    Posisikan dokumen di dalam bingkai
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
          <div className="relative z-10 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Preview Foto Scan */}
              <div className="md:col-span-5 neu-inset rounded-2xl p-3 space-y-2.5 border border-slate-600/35">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#E2E8F0]">Hasil Foto Scan</span>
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
                <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-700/60 max-h-56 flex items-center justify-center">
                  <img
                    src={capturedImageUrl}
                    alt="Preview Hasil Scan Surat Jalan"
                    className="max-h-56 w-auto object-contain"
                  />
                </div>
                {pdfDataUrl && (
                  <a
                    href={pdfDataUrl}
                    download={pdfFileName || 'Surat_Jalan_Scan.pdf'}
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
                      Menjalankan OCR &amp; Konversi ke PDF Otomatis...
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

            {/* Tabel Material Hasil OCR (Editable) */}
            {!scanningOcr && (
              <div className="neu-inset rounded-2xl p-3.5 space-y-3 border border-slate-600/35">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#F8FAFC]">
                    Hasil Ekstraksi Material ({rows.length} Baris · Bisa Diedit)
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

                <div className="overflow-x-auto max-h-56 overflow-y-auto">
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
                              className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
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
                              className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-600/40 text-xs font-mono-num text-[#F8FAFC] outline-none"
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
                              className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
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
                              className="p-1 text-rose-400 hover:bg-rose-500/15 rounded-lg cursor-pointer"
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
                className="btn-neu min-h-[42px] px-4 py-2 !rounded-xl text-xs font-bold cursor-pointer"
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
                      ? 'Gunakan Material & Lampirkan PDF ke Form'
                      : 'Simpan PDF & Kirim ke Admin Kantor / Manager Teknik'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
