import React, { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  PackageCheck,
  Plus,
  Save,
  ScanLine,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  MATERIAL_PLN_STATUS_LIST,
  PEMBERI_KERJA_LIST,
  PLN_SUB_KATEGORI_LIST,
  isFullAccessRole,
  type MaterialPlnRow,
  type MaterialPlnStatus,
  type PemberiKerjaKategori,
  type PlnSubKategori,
  type Proyek,
  type ScanDocumentType,
  type UserProfile,
} from '../types';
import { formatTanggal } from '../utils/format';
import {
  extractMaterialsFromDocumentFile,
  type ExtractedMaterialItem,
} from '../utils/materialDocumentOcr';
import { MaterialDocumentScannerModal } from './MaterialDocumentScannerModal';

interface PenambahanPekerjaanPanelProps {
  token: string;
  user: UserProfile;
  proyekList: Proyek[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const MAX_RAW_FILE_BYTES = 4 * 1024 * 1024; // 4 MB limit before compression
const MAX_IMAGE_WIDTH = 1200;

function readFileAsDataUrl(file: File): Promise<{ dataUrl: string; name: string }> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_RAW_FILE_BYTES) {
      reject(new Error(`Ukuran file "${file.name}" melebihi 4 MB. Mohon kompres terlebih dahulu.`));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Gagal membaca file "${file.name}".`));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error(`Konten file "${file.name}" kosong.`));
        return;
      }

      // Kompres gambar ringan agar cepat disinkronkan di HP RAM 4GB
      if (file.type.startsWith('image/') && !file.type.includes('svg')) {
        const img = new Image();
        img.onerror = () => resolve({ dataUrl: result, name: file.name });
        img.onload = () => {
          try {
            const scale = img.width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve({ dataUrl: result, name: file.name });
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const compressed = canvas.toDataURL('image/jpeg', 0.78);
            resolve({
              dataUrl: compressed.length < result.length ? compressed : result,
              name: file.name,
            });
          } catch {
            resolve({ dataUrl: result, name: file.name });
          }
        };
        img.src = result;
        return;
      }

      resolve({ dataUrl: result, name: file.name });
    };
    reader.readAsDataURL(file);
  });
}

function createMaterialRow(): MaterialPlnRow {
  return {
    id: `mat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    nama_material: '',
    jumlah: '',
    status_barang: 'Tersedia',
  };
}

function getStatusBadgeClass(status: MaterialPlnStatus): string {
  switch (status) {
    case 'Tersedia':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    case 'Sudah Diambil':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/40';
    case 'Menunggu Reservasi':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
    case 'Kurang':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-500/40';
  }
}

function getJobCategory(p: Proyek): string {
  if (p.pemberi_kerja && p.pemberi_kerja.trim()) return p.pemberi_kerja.trim();
  const klienLower = String(p.klien || '').toLowerCase();
  if (klienLower.includes('pekalongan') || p.sumber_klien === 'PLN') return 'PLN UP3 Pekalongan';
  if (klienLower.includes('key point')) return 'Key Point';
  if (klienLower.includes('pelanggan')) return 'Pelanggan';
  if (klienLower.includes('kautsar')) return 'Al-Kautsar';
  if (klienLower.includes('jaya terang')) return 'Jaya Terang Restu';
  return 'Lainnya';
}

function AttachmentPill({
  label,
  dataUrl,
  fileName,
}: {
  label: string;
  dataUrl?: string;
  fileName?: string;
}) {
  if (!dataUrl) return null;
  const isImage = dataUrl.startsWith('data:image/');
  return (
    <a
      href={dataUrl}
      target="_blank"
      rel="noreferrer"
      download={fileName || `${label.toLowerCase().replace(/\s+/g, '_')}`}
      className="btn-neu min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 text-[#F8FAFC] hover:text-white cursor-pointer"
      title={fileName || label}
    >
      {isImage ? (
        <FileImage className="w-3.5 h-3.5 text-sky-300 shrink-0" />
      ) : (
        <FileText className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      )}
      <span className="truncate max-w-[150px]">{fileName || label}</span>
      {isImage ? (
        <ExternalLink className="w-3 h-3 text-[#94A3B8] shrink-0" />
      ) : (
        <Download className="w-3 h-3 text-[#94A3B8] shrink-0" />
      )}
    </a>
  );
}

export const PenambahanPekerjaanPanel: React.FC<PenambahanPekerjaanPanelProps> = ({
  token,
  user,
  proyekList,
  onRefresh,
  onNotify,
}) => {
  const canInput =
    isFullAccessRole(user.role) ||
    user.role === 'manager_teknik' ||
    user.role === 'staf_teknik';

  const [selectedKategori, setSelectedKategori] =
    useState<PemberiKerjaKategori>('PLN UP3 Pekalongan');
  const [selectedSubKategori, setSelectedSubKategori] = useState<PlnSubKategori>('PB/PD');

  // Form fields (tanpa Jenis Pekerjaan, Nilai Kontrak & Estimasi Biaya)
  const [namaPelanggan, setNamaPelanggan] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [fileSpk, setFileSpk] = useState('');
  const [fileSpkNama, setFileSpkNama] = useState('');
  const [fileGambar, setFileGambar] = useState('');
  const [fileGambarNama, setFileGambarNama] = useState('');
  const [fileReservasi, setFileReservasi] = useState('');
  const [fileReservasiNama, setFileReservasiNama] = useState('');
  const [fileSuratJalan, setFileSuratJalan] = useState('');
  const [fileSuratJalanNama, setFileSuratJalanNama] = useState('');
  const [fileDaftarMaterial, setFileDaftarMaterial] = useState('');
  const [fileDaftarMaterialNama, setFileDaftarMaterialNama] = useState('');
  const [scannedFromCamera, setScannedFromCamera] = useState(false);
  const [scannedReservasiFromCamera, setScannedReservasiFromCamera] = useState(false);
  const [scannedMaterialFromCamera, setScannedMaterialFromCamera] = useState(false);
  const [materialRows, setMaterialRows] = useState<MaterialPlnRow[]>(() => [createMaterialRow()]);

  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [importingDoc, setImportingDoc] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTargetJobId, setScannerTargetJobId] = useState<string | 'NEW_FORM'>('NEW_FORM');

  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editingRows, setEditingRows] = useState<MaterialPlnRow[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const spkInputRef = useRef<HTMLInputElement | null>(null);
  const gambarInputRef = useRef<HTMLInputElement | null>(null);
  const reservasiInputRef = useRef<HTMLInputElement | null>(null);
  const suratJalanInputRef = useRef<HTMLInputElement | null>(null);
  const importDocInputRef = useRef<HTMLInputElement | null>(null);

  const isPln = selectedKategori === 'PLN UP3 Pekalongan';
  const materialSectionLabel = isPln ? 'Material PLN' : 'Material';

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const kat of PEMBERI_KERJA_LIST) map[kat] = 0;
    for (const p of proyekList) {
      const kat = getJobCategory(p);
      map[kat] = (map[kat] || 0) + 1;
    }
    return map;
  }, [proyekList]);

  const countsByPlnSub = useMemo(() => {
    const map: Record<string, number> = {};
    for (const sub of PLN_SUB_KATEGORI_LIST) map[sub] = 0;
    for (const p of proyekList) {
      if (getJobCategory(p) === 'PLN UP3 Pekalongan' && p.sub_kategori) {
        map[p.sub_kategori] = (map[p.sub_kategori] || 0) + 1;
      }
    }
    return map;
  }, [proyekList]);

  const filteredJobs = useMemo(() => {
    return proyekList.filter((p) => {
      if (getJobCategory(p) !== selectedKategori) return false;
      if (isPln && p.sub_kategori && p.sub_kategori !== selectedSubKategori) return false;
      if (isPln && !p.sub_kategori && selectedSubKategori !== 'PB/PD') return false;
      return true;
    });
  }, [proyekList, selectedKategori, selectedSubKategori, isPln]);

  const handleUpload = async (
    file: File | undefined,
    field: 'spk' | 'gambar' | 'reservasi' | 'surat_jalan'
  ) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const { dataUrl, name } = await readFileAsDataUrl(file);
      if (field === 'spk') {
        setFileSpk(dataUrl);
        setFileSpkNama(name);
      } else if (field === 'gambar') {
        setFileGambar(dataUrl);
        setFileGambarNama(name);
      } else if (field === 'reservasi') {
        setFileReservasi(dataUrl);
        setFileReservasiNama(name);
        setScannedReservasiFromCamera(false);
      } else {
        setFileSuratJalan(dataUrl);
        setFileSuratJalanNama(name);
        setScannedFromCamera(false);
      }
      onNotify(`File "${name}" siap disimpan bersama pekerjaan.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const mergeExtractedMaterialsIntoForm = (items: ExtractedMaterialItem[]) => {
    if (items.length === 0) return;
    const mapped: MaterialPlnRow[] = items.map((item) => ({
      id: `mat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      nama_material: item.nama_material,
      jumlah: item.jumlah || '1 unit',
      status_barang: item.status_barang || 'Tersedia',
    }));
    setMaterialRows((prev) => {
      const nonEmpty = prev.filter((r) => r.nama_material.trim() || r.jumlah.trim());
      return [...nonEmpty, ...mapped];
    });
  };

  const handleImportDocumentFile = async (file: File | undefined) => {
    if (!file) return;
    setImportingDoc(true);
    try {
      const res = await extractMaterialsFromDocumentFile(file);
      if (res.items.length === 0) {
        onNotify(
          `Dokumen "${file.name}" terbaca tetapi tidak ditemukan baris material terstruktur. Silakan tambah baris secara manual.`,
          'error'
        );
        return;
      }
      mergeExtractedMaterialsIntoForm(res.items);
      onNotify(
        `Berhasil mengekstrak ${res.items.length} baris material dari "${file.name}" ke tabel ${materialSectionLabel}.`
      );
    } catch (err) {
      onNotify((err as Error).message || `Gagal membaca dokumen "${file.name}".`, 'error');
    } finally {
      setImportingDoc(false);
      if (importDocInputRef.current) importDocInputRef.current.value = '';
    }
  };

  const handleApplyScannerToNewForm = (payload: {
    docType: ScanDocumentType;
    materials: ExtractedMaterialItem[];
    pdfDataUrl: string;
    pdfFileName: string;
  }) => {
    if (payload.materials.length > 0) {
      mergeExtractedMaterialsIntoForm(payload.materials);
    }
    if (payload.docType === 'surat_jalan') {
      setFileSuratJalan(payload.pdfDataUrl);
      setFileSuratJalanNama(payload.pdfFileName);
      setScannedFromCamera(true);
    } else if (payload.docType === 'surat_reservasi') {
      setFileReservasi(payload.pdfDataUrl);
      setFileReservasiNama(payload.pdfFileName);
      setScannedReservasiFromCamera(true);
    } else {
      setFileDaftarMaterial(payload.pdfDataUrl);
      setFileDaftarMaterialNama(payload.pdfFileName);
      setScannedMaterialFromCamera(true);
    }
  };

  const handleUpdateMaterialRow = (
    id: string,
    key: keyof Omit<MaterialPlnRow, 'id'>,
    value: string
  ) => {
    setMaterialRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [key]: value } : row))
    );
  };

  const handleRemoveMaterialRow = (id: string) => {
    setMaterialRows((prev) => (prev.length <= 1 ? [createMaterialRow()] : prev.filter((r) => r.id !== id)));
  };

  const handleResetForm = () => {
    setNamaPelanggan('');
    setLokasi('');
    setFileSpk('');
    setFileSpkNama('');
    setFileGambar('');
    setFileGambarNama('');
    setFileReservasi('');
    setFileReservasiNama('');
    setFileSuratJalan('');
    setFileSuratJalanNama('');
    setFileDaftarMaterial('');
    setFileDaftarMaterialNama('');
    setScannedFromCamera(false);
    setScannedReservasiFromCamera(false);
    setScannedMaterialFromCamera(false);
    setMaterialRows([createMaterialRow()]);
    if (spkInputRef.current) spkInputRef.current.value = '';
    if (gambarInputRef.current) gambarInputRef.current.value = '';
    if (reservasiInputRef.current) reservasiInputRef.current.value = '';
    if (suratJalanInputRef.current) suratJalanInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaPelanggan.trim()) {
      onNotify('Nama Pelanggan wajib diisi.', 'error');
      return;
    }

    const cleanedMaterials = materialRows
      .filter((r) => r.nama_material.trim() || r.jumlah.trim())
      .map((r) => ({
        ...r,
        nama_material: r.nama_material.trim(),
        jumlah: r.jumlah.trim(),
      }));

    const composedName = namaPelanggan.trim();

    setSaving(true);
    try {
      await apiFetch<Proyek>('/api/proyek', {
        method: 'POST',
        token,
        body: {
          nama_proyek: composedName,
          nama_pelanggan: namaPelanggan.trim(),
          pemberi_kerja: selectedKategori,
          sub_kategori: isPln ? selectedSubKategori : undefined,
          sumber_klien: isPln ? 'PLN' : 'Perusahaan Swasta / Lainnya',
          klien: selectedKategori,
          lokasi: lokasi.trim() || 'Area Kerja PT SMSI Pekalongan',
          nilai_kontrak: 0,
          estimasi_biaya_operasional: 0,
          file_spk: fileSpk || undefined,
          file_spk_nama: fileSpkNama || undefined,
          file_gambar_pekerjaan: fileGambar || undefined,
          file_gambar_pekerjaan_nama: fileGambarNama || undefined,
          file_reservasi: fileReservasi || undefined,
          file_reservasi_url: fileReservasi || undefined,
          file_reservasi_nama: fileReservasiNama || undefined,
          file_surat_jalan: fileSuratJalan || undefined,
          file_surat_jalan_url: fileSuratJalan || undefined,
          file_surat_jalan_nama: fileSuratJalanNama || undefined,
          file_daftar_material_url: fileDaftarMaterial || undefined,
          file_daftar_material_nama: fileDaftarMaterialNama || undefined,
          from_scanner_pdf: scannedFromCamera && Boolean(fileSuratJalan),
          from_scanner_reservasi: scannedReservasiFromCamera && Boolean(fileReservasi),
          from_scanner_material: scannedMaterialFromCamera && Boolean(fileDaftarMaterial),
          material_pln: cleanedMaterials,
          status: 'Berjalan',
          is_technical_job: true,
        },
      });
      handleResetForm();
      await onRefresh();
      onNotify(
        `Pekerjaan "${composedName}" berhasil disimpan & langsung diteruskan real-time ke Dashboard Mandor (Progres Pekerjaan).`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const startEditJobMaterials = (job: Proyek) => {
    setEditingJobId(job.id);
    setExpandedJobId(job.id);
    const existing = Array.isArray(job.material_pln) ? job.material_pln : [];
    setEditingRows(existing.length > 0 ? existing.map((m) => ({ ...m })) : [createMaterialRow()]);
  };

  const handleSaveJobMaterials = async (jobId: string) => {
    const cleaned = editingRows
      .filter((r) => r.nama_material.trim() || r.jumlah.trim())
      .map((r) => ({
        ...r,
        nama_material: r.nama_material.trim(),
        jumlah: r.jumlah.trim(),
      }));
    setSavingEdit(true);
    try {
      await apiFetch<Proyek>(`/api/proyek/${jobId}/teknis`, {
        method: 'PATCH',
        token,
        body: { material_pln: cleaned },
      });
      setEditingJobId(null);
      await onRefresh();
      onNotify('Tabel Material PLN berhasil diperbarui secara real-time.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. BARIS 6 TOMBOL KATEGORI PEMBERI KERJA */}
      <section className="dark-metallic-card p-4 sm:p-5 space-y-3">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#CBD5E1] shrink-0" />
              <span>Kategori Pemberi Kerja</span>
            </h2>
            <p className="text-[11px] text-[#94A3B8]">
              Pilih kategori pemberi kerja untuk menampilkan form input teknis &amp; daftar pekerjaan aktif.
            </p>
          </div>
          <span className="text-[11px] font-bold text-[#CBD5E1] font-mono-num">
            Total {proyekList.length} Pekerjaan
          </span>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
          {PEMBERI_KERJA_LIST.map((kat) => {
            const active = selectedKategori === kat;
            return (
              <button
                key={kat}
                type="button"
                onClick={() => setSelectedKategori(kat)}
                className={`shrink-0 min-h-[42px] px-4 py-2 !rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-transform active:scale-[0.98] inline-flex items-center gap-2 ${
                  active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1] hover:text-white'
                }`}
              >
                <span>{kat}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-num font-extrabold ${
                    active ? 'bg-slate-900/15 text-slate-900' : 'bg-slate-800/80 text-[#94A3B8]'
                  }`}
                >
                  {countsByCategory[kat] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* 2. SUB-KATEGORI PLN UP3 PEKALONGAN (PB/PD + HAR, AI, PFK, Lainnya) */}
        {isPln && (
          <div className="relative z-10 pt-3 border-t border-slate-400/15 space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Sub-Kategori PLN UP3 Pekalongan
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PLN_SUB_KATEGORI_LIST.map((sub) => {
                const active = selectedSubKategori === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSelectedSubKategori(sub)}
                    className={`min-h-[38px] px-4 py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer transition-transform active:scale-[0.98] inline-flex items-center gap-2 ${
                      active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    <span>{sub}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-num ${
                        active ? 'bg-slate-900/15 text-slate-900' : 'bg-slate-800/80 text-[#94A3B8]'
                      }`}
                    >
                      {countsByPlnSub[sub] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. FORM INPUT PEKERJAAN & MATERIAL PLN */}
      {canInput && (
        <section className="dark-metallic-card p-5 sm:p-6 space-y-5">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-400/15">
            <div className="space-y-0.5">
              <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#E2E8F0] shrink-0" />
                <span>
                  Form Penambahan Pekerjaan · {selectedKategori}
                  {isPln ? ` (${selectedSubKategori})` : ''}
                </span>
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Data teknis, dokumen SPK/Gambar, dan tabel {materialSectionLabel} langsung tersimpan real-time ke Supabase.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="relative z-10 space-y-5">
            {/* Baris Input Utama */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#E2E8F0]">
                  Nama Pelanggan *
                </label>
                <input
                  value={namaPelanggan}
                  onChange={(e) => setNamaPelanggan(e.target.value)}
                  required
                  placeholder="Contoh: PT Batik Jaya / Nama Pelanggan"
                  className="w-full min-h-[44px] px-3.5 py-2.5 neu-inset rounded-xl text-sm font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#94A3B8]">
                  Lokasi Pekerjaan (Opsional)
                </label>
                <input
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  placeholder="Alamat / ULP / Kecamatan lokasi pekerjaan"
                  className="w-full min-h-[44px] px-3.5 py-2.5 neu-inset rounded-xl text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none"
                />
              </div>
            </div>

            {/* Baris Upload SPK & Gambar Pekerjaan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Upload File SPK */}
              <div className="neu-inset rounded-2xl p-4 space-y-2.5 border border-slate-600/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>File SPK</span>
                  </span>
                  {fileSpk && (
                    <button
                      type="button"
                      onClick={() => {
                        setFileSpk('');
                        setFileSpkNama('');
                        if (spkInputRef.current) spkInputRef.current.value = '';
                      }}
                      className="text-[11px] font-bold text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
                <input
                  ref={spkInputRef}
                  type="file"
                  accept=".pdf,image/*,.doc,.docx"
                  onChange={(e) => void handleUpload(e.target.files?.[0], 'spk')}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => spkInputRef.current?.click()}
                  disabled={uploadingField === 'spk'}
                  className="btn-neu w-full min-h-[42px] px-3.5 py-2 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 text-[#F8FAFC] cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {uploadingField === 'spk'
                      ? 'Membaca file...'
                      : fileSpkNama
                        ? `Ganti SPK: ${fileSpkNama}`
                        : 'Upload File SPK (PDF / Gambar)'}
                  </span>
                </button>
                {fileSpk && (
                  <p className="text-[11px] text-emerald-300 font-semibold truncate">
                    Terlampir: {fileSpkNama}
                  </p>
                )}
              </div>

              {/* Upload File Gambar Pekerjaan */}
              <div className="neu-inset rounded-2xl p-4 space-y-2.5 border border-slate-600/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
                    <FileImage className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>Gambar Pekerjaan</span>
                  </span>
                  {fileGambar && (
                    <button
                      type="button"
                      onClick={() => {
                        setFileGambar('');
                        setFileGambarNama('');
                        if (gambarInputRef.current) gambarInputRef.current.value = '';
                      }}
                      className="text-[11px] font-bold text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
                <input
                  ref={gambarInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => void handleUpload(e.target.files?.[0], 'gambar')}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => gambarInputRef.current?.click()}
                  disabled={uploadingField === 'gambar'}
                  className="btn-neu w-full min-h-[42px] px-3.5 py-2 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 text-[#F8FAFC] cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {uploadingField === 'gambar'
                      ? 'Mengompres gambar...'
                      : fileGambarNama
                        ? `Ganti Gambar: ${fileGambarNama}`
                        : 'Upload File Gambar Pekerjaan'}
                  </span>
                </button>
                {fileGambar && fileGambar.startsWith('data:image/') && (
                  <div className="rounded-xl overflow-hidden border border-slate-600/40 bg-slate-950/60 max-h-40 flex items-center justify-center">
                    <img
                      src={fileGambar}
                      alt={fileGambarNama || 'Preview Gambar Pekerjaan'}
                      className="max-h-40 w-auto object-contain"
                    />
                  </div>
                )}
                {fileGambar && !fileGambar.startsWith('data:image/') && (
                  <p className="text-[11px] text-emerald-300 font-semibold truncate">
                    Terlampir: {fileGambarNama}
                  </p>
                )}
              </div>
            </div>

            {/* Section Material Dinamis (Material PLN untuk PLN UP3 Pekalongan, Material untuk kategori lain) */}
            <div className="neu-inset rounded-2xl p-4 sm:p-5 space-y-4 border border-slate-500/30">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h4 className="text-sm font-extrabold text-[#F8FAFC] flex items-center gap-2">
                    <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{materialSectionLabel}</span>
                  </h4>
                  <p className="text-[11px] text-[#94A3B8]">
                    {isPln
                      ? 'Unggah Reservasi & Surat Jalan, import PDF/Word, atau scan dokumen Material PLN.'
                      : 'Kelola daftar Material, import dari file PDF/Word (.docx), atau scan Surat Jalan.'}
                  </p>
                </div>

                <input
                  ref={importDocInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
                  onChange={(e) => void handleImportDocumentFile(e.target.files?.[0])}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={importingDoc}
                    onClick={() => importDocInputRef.current?.click()}
                    className="btn-silver-neu-3d min-h-[38px] px-3.5 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {importingDoc ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {importingDoc
                        ? 'Membaca Dokumen...'
                        : 'Import Material dari PDF / Word (.DOCX)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setScannerTargetJobId('NEW_FORM');
                      setScannerOpen(true);
                    }}
                    className="btn-silver-neu-3d min-h-[38px] px-3.5 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ScanLine className="w-3.5 h-3.5 shrink-0" />
                    <span>Scan Dokumen (Surat Jalan, Reservasi &amp; Material)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMaterialRows((prev) => [...prev, createMaterialRow()])}
                    className="btn-silver-neu-3d min-h-[38px] px-3.5 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>+ Tambah Baris Material</span>
                  </button>
                </div>
              </div>

              {/* Upload Reservasi & Surat Jalan (khusus PLN UP3 Pekalongan) */}
              {isPln ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <input
                      ref={reservasiInputRef}
                      type="file"
                      accept=".pdf,image/*,.doc,.docx,.xls,.xlsx"
                      onChange={(e) => void handleUpload(e.target.files?.[0], 'reservasi')}
                      className="hidden"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => reservasiInputRef.current?.click()}
                        disabled={uploadingField === 'reservasi'}
                        className="btn-neu flex-1 min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 text-[#F8FAFC] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        <span className="truncate">
                          {uploadingField === 'reservasi'
                            ? 'Membaca...'
                            : fileReservasiNama
                              ? `Reservasi: ${fileReservasiNama}`
                              : 'Upload File Reservasi'}
                        </span>
                      </button>
                      {fileReservasi && (
                        <button
                          type="button"
                          onClick={() => {
                            setFileReservasi('');
                            setFileReservasiNama('');
                            setScannedReservasiFromCamera(false);
                            if (reservasiInputRef.current) reservasiInputRef.current.value = '';
                          }}
                          className="btn-neu min-h-[40px] px-2.5 !rounded-xl text-rose-400 cursor-pointer"
                          title="Hapus file reservasi"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <input
                      ref={suratJalanInputRef}
                      type="file"
                      accept=".pdf,image/*,.doc,.docx,.xls,.xlsx"
                      onChange={(e) => void handleUpload(e.target.files?.[0], 'surat_jalan')}
                      className="hidden"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => suratJalanInputRef.current?.click()}
                        disabled={uploadingField === 'surat_jalan'}
                        className="btn-neu flex-1 min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 text-[#F8FAFC] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span className="truncate">
                          {uploadingField === 'surat_jalan'
                            ? 'Membaca...'
                            : fileSuratJalanNama
                              ? `Surat Jalan: ${fileSuratJalanNama}`
                              : 'Upload File Surat Jalan'}
                        </span>
                      </button>
                      {fileSuratJalan && (
                        <button
                          type="button"
                          onClick={() => {
                            setFileSuratJalan('');
                            setFileSuratJalanNama('');
                            setScannedFromCamera(false);
                            if (suratJalanInputRef.current) suratJalanInputRef.current.value = '';
                          }}
                          className="btn-neu min-h-[40px] px-2.5 !rounded-xl text-rose-400 cursor-pointer"
                          title="Hapus file surat jalan"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                (fileSuratJalan || fileReservasi || fileDaftarMaterial) && (
                  <div className="space-y-2">
                    {fileSuratJalan && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span className="font-bold text-emerald-200 truncate">
                            PDF Scan Surat Jalan siap kirim: {fileSuratJalanNama}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={fileSuratJalan}
                            download={fileSuratJalanNama || 'Surat_Jalan_Scan.pdf'}
                            className="text-sky-300 hover:text-sky-200 font-bold underline"
                          >
                            Unduh PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setFileSuratJalan('');
                              setFileSuratJalanNama('');
                              setScannedFromCamera(false);
                            }}
                            className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    )}
                    {fileReservasi && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-sky-300 shrink-0" />
                          <span className="font-bold text-sky-200 truncate">
                            PDF Scan Surat Reservasi siap kirim: {fileReservasiNama}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={fileReservasi}
                            download={fileReservasiNama || 'Surat_Reservasi_Scan.pdf'}
                            className="text-sky-300 hover:text-sky-200 font-bold underline"
                          >
                            Unduh PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setFileReservasi('');
                              setFileReservasiNama('');
                              setScannedReservasiFromCamera(false);
                            }}
                            className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    )}
                    {fileDaftarMaterial && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                          <span className="font-bold text-amber-200 truncate">
                            PDF Scan Daftar Material siap kirim: {fileDaftarMaterialNama}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={fileDaftarMaterial}
                            download={fileDaftarMaterialNama || 'Daftar_Material_Scan.pdf'}
                            className="text-sky-300 hover:text-sky-200 font-bold underline"
                          >
                            Unduh PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setFileDaftarMaterial('');
                              setFileDaftarMaterialNama('');
                              setScannedMaterialFromCamera(false);
                            }}
                            className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}

              {isPln && fileDaftarMaterial && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="font-bold text-amber-200 truncate">
                      PDF Scan Daftar Material siap kirim: {fileDaftarMaterialNama}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={fileDaftarMaterial}
                      download={fileDaftarMaterialNama || 'Daftar_Material_Scan.pdf'}
                      className="text-sky-300 hover:text-sky-200 font-bold underline"
                    >
                      Unduh PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setFileDaftarMaterial('');
                        setFileDaftarMaterialNama('');
                        setScannedMaterialFromCamera(false);
                      }}
                      className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              )}

              {/* Tabel Material PLN Editable */}
              <div className="overflow-x-auto rounded-xl border border-slate-600/35 bg-slate-950/50">
                <table className="w-full min-w-[540px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-600/35 text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                      <th className="py-2.5 px-3 w-10 text-center">#</th>
                      <th className="py-2.5 px-3">Nama Material</th>
                      <th className="py-2.5 px-3 w-36">Jumlah</th>
                      <th className="py-2.5 px-3 w-52">Status Barang</th>
                      <th className="py-2.5 px-3 w-16 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materialRows.map((row, idx) => (
                      <tr key={row.id} className="border-b border-slate-700/30 last:border-b-0">
                        <td className="py-2 px-3 text-center text-xs font-mono-num text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2">
                          <input
                            value={row.nama_material}
                            onChange={(e) =>
                              handleUpdateMaterialRow(row.id, 'nama_material', e.target.value)
                            }
                            placeholder="Contoh: Kabel TIC 3x70+50 mm² / MCB 3P"
                            className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-600/40 text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/50 outline-none focus:border-slate-300"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            value={row.jumlah}
                            onChange={(e) =>
                              handleUpdateMaterialRow(row.id, 'jumlah', e.target.value)
                            }
                            placeholder="Contoh: 120 m / 2 unit"
                            className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-600/40 text-xs font-mono-num font-bold text-[#F8FAFC] placeholder:text-[#94A3B8]/50 outline-none focus:border-slate-300"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={row.status_barang}
                            onChange={(e) =>
                              handleUpdateMaterialRow(
                                row.id,
                                'status_barang',
                                e.target.value as MaterialPlnStatus
                              )
                            }
                            className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-extrabold outline-none cursor-pointer ${getStatusBadgeClass(row.status_barang)}`}
                          >
                            {MATERIAL_PLN_STATUS_LIST.map((st) => (
                              <option key={st} value={st} className="bg-slate-900 text-[#F8FAFC]">
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveMaterialRow(row.id)}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
                            title="Hapus baris material"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tombol Submit Putih 3D Neumorphism */}
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleResetForm}
                disabled={saving}
                className="btn-neu min-h-[42px] px-4 py-2 !rounded-xl text-xs font-bold cursor-pointer"
              >
                Reset Form
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-silver-neu-3d min-h-[44px] px-6 py-2.5 !rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{saving ? 'Menyimpan ke Supabase...' : 'Simpan Pekerjaan'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 4. DAFTAR PEKERJAAN TERSIMPAN */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              Daftar Pekerjaan · {selectedKategori}
              {isPln ? ` (${selectedSubKategori})` : ''}
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              {filteredJobs.length} paket pekerjaan tercatat &amp; tersinkronisasi real-time.
            </p>
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="dark-metallic-card p-8 text-center space-y-1.5">
            <p className="relative z-10 text-sm font-extrabold text-[#F8FAFC]">
              Belum ada pekerjaan pada kategori {selectedKategori}
              {isPln ? ` · ${selectedSubKategori}` : ''}.
            </p>
            <p className="relative z-10 text-xs text-[#94A3B8]">
              Gunakan form di atas untuk menambahkan pekerjaan baru beserta dokumen &amp; tabel {materialSectionLabel}.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredJobs.map((job) => {
              const isOpen = expandedJobId === job.id;
              const isEditingThis = editingJobId === job.id;
              const mats = Array.isArray(job.material_pln) ? job.material_pln : [];
              const jobIsPln = getJobCategory(job) === 'PLN UP3 Pekalongan';
              const jobMatTitle = jobIsPln ? 'Material PLN' : 'Material';
              const suratJalanHref = job.file_surat_jalan_url || job.file_surat_jalan;
              return (
                <div key={job.id} className="dark-metallic-card p-4 sm:p-5 space-y-3">
                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono-num font-extrabold text-sky-300">
                          {job.kode_proyek}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold border border-slate-500/40 bg-slate-800/80 text-[#E2E8F0]">
                          {getJobCategory(job)}
                          {job.sub_kategori ? ` · ${job.sub_kategori}` : ''}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                          {job.status}
                        </span>
                      </div>
                      <h4 className="text-base font-extrabold text-[#F8FAFC]">
                        {job.nama_pelanggan || job.nama_proyek}
                      </h4>
                      <p className="text-[11px] text-[#94A3B8]">
                        Lokasi: {job.lokasi} · Diperbarui {formatTanggal(job.updated_at || job.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <AttachmentPill
                        label="SPK"
                        dataUrl={job.file_spk}
                        fileName={job.file_spk_nama}
                      />
                      <AttachmentPill
                        label="Gambar"
                        dataUrl={job.file_gambar_pekerjaan}
                        fileName={job.file_gambar_pekerjaan_nama}
                      />
                      <AttachmentPill
                        label="Reservasi"
                        dataUrl={job.file_reservasi_url || job.file_reservasi}
                        fileName={job.file_reservasi_nama || 'Surat_Reservasi.pdf'}
                      />
                      <AttachmentPill
                        label="Surat Jalan PDF"
                        dataUrl={suratJalanHref}
                        fileName={job.file_surat_jalan_nama || 'Surat_Jalan.pdf'}
                      />
                      <AttachmentPill
                        label="Daftar Material PDF"
                        dataUrl={job.file_daftar_material_url}
                        fileName={job.file_daftar_material_nama || 'Daftar_Material.pdf'}
                      />
                      {canInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setScannerTargetJobId(job.id);
                            setScannerOpen(true);
                          }}
                          className="btn-neu min-h-[36px] px-3 py-1.5 !rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 text-emerald-300 cursor-pointer"
                          title="Scan Surat Jalan, Surat Reservasi, atau Daftar Material & kirim PDF ke Admin Kantor & Manager Teknik"
                        >
                          <ScanLine className="w-3.5 h-3.5 shrink-0" />
                          <span>Scan Dokumen</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedJobId(isOpen ? null : job.id)}
                        className="btn-neu min-h-[36px] px-3 py-1.5 !rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          {jobMatTitle} ({mats.length})
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Preview Gambar Pekerjaan jika tersedia */}
                  {isOpen && job.file_gambar_pekerjaan?.startsWith('data:image/') && (
                    <div className="relative z-10 rounded-2xl border border-slate-600/35 bg-slate-950/60 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                      <img
                        src={job.file_gambar_pekerjaan}
                        alt={job.file_gambar_pekerjaan_nama || 'Gambar Pekerjaan'}
                        className="max-h-40 w-auto rounded-xl object-contain border border-slate-700/60"
                      />
                      <div className="space-y-1 text-xs">
                        <p className="font-extrabold text-[#F8FAFC]">Gambar Pekerjaan</p>
                        <p className="text-[#94A3B8]">{job.file_gambar_pekerjaan_nama || 'gambar_pekerjaan.jpg'}</p>
                      </div>
                    </div>
                  )}

                  {/* Tabel Material Tersimpan */}
                  {isOpen && (
                    <div className="relative z-10 neu-inset rounded-2xl p-3.5 sm:p-4 space-y-3 border border-slate-600/30">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0]">
                          Tabel {jobMatTitle}
                        </h5>
                        {canInput && !isEditingThis && (
                          <button
                            type="button"
                            onClick={() => startEditJobMaterials(job)}
                            className="btn-neu min-h-[32px] px-3 py-1 !rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Edit Material
                          </button>
                        )}
                        {canInput && isEditingThis && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingRows((prev) => [...prev, createMaterialRow()])}
                              className="btn-neu min-h-[32px] px-2.5 py-1 !rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              Baris
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingJobId(null)}
                              className="btn-neu min-h-[32px] px-2.5 py-1 !rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveJobMaterials(job.id)}
                              className="btn-silver-neu-3d min-h-[32px] px-3 py-1 !rounded-lg text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                            >
                              {savingEdit ? 'Menyimpan...' : 'Simpan'}
                            </button>
                          </div>
                        )}
                      </div>

                      {!isEditingThis ? (
                        mats.length === 0 ? (
                          <p className="text-xs text-[#94A3B8]">
                            Belum ada baris material PLN tercatat pada pekerjaan ini.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[440px] text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-slate-600/35 text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                                  <th className="py-2 px-2 w-8 text-center">#</th>
                                  <th className="py-2 px-2">Nama Material</th>
                                  <th className="py-2 px-2 w-32">Jumlah</th>
                                  <th className="py-2 px-2 w-44">Status Barang</th>
                                </tr>
                              </thead>
                              <tbody>
                                {mats.map((m, idx) => (
                                  <tr key={m.id || idx} className="border-b border-slate-700/25 last:border-b-0">
                                    <td className="py-2 px-2 text-center font-mono-num text-[#94A3B8]">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-2 font-semibold text-[#F8FAFC]">
                                      {m.nama_material || '-'}
                                    </td>
                                    <td className="py-2 px-2 font-mono-num font-bold text-[#E2E8F0]">
                                      {m.jumlah || '-'}
                                    </td>
                                    <td className="py-2 px-2">
                                      <span
                                        className={`inline-flex px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold ${getStatusBadgeClass(m.status_barang)}`}
                                      >
                                        {m.status_barang}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[520px] text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-600/35 text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                                <th className="py-2 px-2">Nama Material</th>
                                <th className="py-2 px-2 w-32">Jumlah</th>
                                <th className="py-2 px-2 w-48">Status Barang</th>
                                <th className="py-2 px-2 w-12 text-center">Hapus</th>
                              </tr>
                            </thead>
                            <tbody>
                              {editingRows.map((m) => (
                                <tr key={m.id} className="border-b border-slate-700/25 last:border-b-0">
                                  <td className="py-1.5 px-1.5">
                                    <input
                                      value={m.nama_material}
                                      onChange={(e) =>
                                        setEditingRows((prev) =>
                                          prev.map((r) =>
                                            r.id === m.id ? { ...r, nama_material: e.target.value } : r
                                          )
                                        )
                                      }
                                      className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                                    />
                                  </td>
                                  <td className="py-1.5 px-1.5">
                                    <input
                                      value={m.jumlah}
                                      onChange={(e) =>
                                        setEditingRows((prev) =>
                                          prev.map((r) =>
                                            r.id === m.id ? { ...r, jumlah: e.target.value } : r
                                          )
                                        )
                                      }
                                      className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-600/40 text-xs font-mono-num text-[#F8FAFC] outline-none"
                                    />
                                  </td>
                                  <td className="py-1.5 px-1.5">
                                    <select
                                      value={m.status_barang}
                                      onChange={(e) =>
                                        setEditingRows((prev) =>
                                          prev.map((r) =>
                                            r.id === m.id
                                              ? {
                                                  ...r,
                                                  status_barang: e.target.value as MaterialPlnStatus,
                                                }
                                              : r
                                          )
                                        )
                                      }
                                      className={`w-full min-h-[34px] px-2 py-1 rounded-lg border text-xs font-extrabold outline-none ${getStatusBadgeClass(m.status_barang)}`}
                                    >
                                      {MATERIAL_PLN_STATUS_LIST.map((st) => (
                                        <option key={st} value={st} className="bg-slate-900 text-[#F8FAFC]">
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-1.5 px-1.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingRows((prev) =>
                                          prev.length <= 1
                                            ? [createMaterialRow()]
                                            : prev.filter((r) => r.id !== m.id)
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
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <MaterialDocumentScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        token={token}
        user={user}
        proyekList={proyekList}
        selectedKategori={selectedKategori}
        selectedCustomerName={namaPelanggan}
        initialTargetJobId={scannerTargetJobId}
        onApplyToNewForm={handleApplyScannerToNewForm}
        onJobSynced={onRefresh}
        onNotify={onNotify}
      />
    </div>
  );
};
