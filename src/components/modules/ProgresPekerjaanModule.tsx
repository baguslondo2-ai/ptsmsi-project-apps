import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  Gauge,
  MessageSquare,
  PackageCheck,
  Send,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  PEMBERI_KERJA_LIST,
  PLN_SUB_KATEGORI_LIST,
  ROLE_LABELS,
  isFullAccessRole,
  type AppDataset,
  type LogProgresPekerjaan,
  type MaterialPlnStatus,
  type PemberiKerjaKategori,
  type PlnSubKategori,
  type Proyek,
  type UserProfile,
} from '../../types';
import { formatTanggal } from '../../utils/format';
import { calcProjectProgress } from '../../utils/projectWorkflow';
import { CompletedJobsLogSection } from '../CompletedJobsLogSection';
import { FeatureHeader } from '../FeatureHeader';

interface ProgresPekerjaanModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const PROGRESS_PRESETS = [10, 25, 50, 75, 100];
const MAX_PROOF_BYTES = 4 * 1024 * 1024;
const MAX_PROOF_WIDTH = 1080;

function clampPct(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_PROOF_BYTES) {
      reject(new Error(`Ukuran foto "${file.name}" melebihi 4 MB.`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto bukti.'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        reject(new Error('Isi file foto kosong.'));
        return;
      }
      if (!file.type.startsWith('image/') || file.type.includes('svg')) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        try {
          const scale = img.width > MAX_PROOF_WIDTH ? MAX_PROOF_WIDTH / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.72);
          resolve(compressed.length < raw.length ? compressed : raw);
        } catch {
          resolve(raw);
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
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

function getMaterialBadgeClass(status: MaterialPlnStatus): string {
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

function getJobProgressPct(p: Proyek): number {
  if (p.status === 'Selesai') return 100;
  if (typeof p.progres_persen === 'number' && Number.isFinite(p.progres_persen)) {
    return clampPct(p.progres_persen);
  }
  if (typeof p.progres_total_persen === 'number' && Number.isFinite(p.progres_total_persen)) {
    return clampPct(p.progres_total_persen);
  }
  return clampPct(calcProjectProgress(p));
}

function AttachmentLink({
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
      <span className="truncate max-w-[140px]">{fileName || label}</span>
      {isImage ? (
        <ExternalLink className="w-3 h-3 text-[#94A3B8] shrink-0" />
      ) : (
        <Download className="w-3 h-3 text-[#94A3B8] shrink-0" />
      )}
    </a>
  );
}

export const ProgresPekerjaanModule: React.FC<ProgresPekerjaanModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);
  const allLogs = useMemo<LogProgresPekerjaan[]>(() => {
    const merged = new Map<string, LogProgresPekerjaan>();
    for (const lg of data.log_progres_pekerjaan || []) {
      if (lg?.id) merged.set(lg.id, lg);
    }
    for (const r of data.laporan_laden || []) {
      if (!r?.id || merged.has(r.id)) continue;
      merged.set(r.id, {
        id: r.id,
        proyek_id: r.proyek_id,
        nama_proyek: r.nama_proyek,
        tanggal: r.tanggal,
        waktu: r.waktu,
        progres_persen: r.progres_persen,
        catatan: r.catatan,
        foto_url: r.foto_url,
        mandor_nama: r.pelapor_role === 'mandor' ? r.pelapor_nama : undefined,
        pelapor_nama: r.pelapor_nama,
        pelapor_role: r.pelapor_role,
        created_at: r.created_at,
      });
    }
    return Array.from(merged.values()).sort((a, b) =>
      (b.created_at || '').localeCompare(a.created_at || '')
    );
  }, [data.log_progres_pekerjaan, data.laporan_laden]);

  const effectiveRole = user.peran_hari_ini || user.role;
  const isLadenRole = user.role === 'laden' || effectiveRole === 'laden';
  const canUpdateProgress =
    !isLadenRole &&
    (isFullAccessRole(user.role) ||
      user.role === 'manager_teknik' ||
      user.role === 'staf_teknik' ||
      user.role === 'mandor' ||
      effectiveRole === 'mandor');

  const isManagerTeknik = user.role === 'manager_teknik' || isFullAccessRole(user.role);
  const canDeleteCompleted =
    isFullAccessRole(user.role) ||
    user.role === 'manager_teknik' ||
    user.role === 'staf_teknik';
  const showCompletedLogTable =
    user.role === 'admin_kantor' ||
    user.role === 'manager_teknik' ||
    user.role === 'staf_teknik' ||
    isFullAccessRole(user.role);

  const activeJobs = useMemo(
    () => proyekList.filter((p) => p.status !== 'Selesai'),
    [proyekList]
  );

  const [filterKategori, setFilterKategori] = useState<'ALL' | PemberiKerjaKategori>('ALL');
  const [filterSub, setFilterSub] = useState<'ALL' | PlnSubKategori>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(() => proyekList[0]?.id || null);

  // Top Mandor real-time input panel state
  const [selectedJobId, setSelectedJobId] = useState<string>(() => activeJobs[0]?.id || '');
  const [panelPct, setPanelPct] = useState<number>(() =>
    activeJobs[0] ? getJobProgressPct(activeJobs[0]) : 0
  );
  const [panelNote, setPanelNote] = useState<string>('');
  const [panelPhoto, setPanelPhoto] = useState<string>('');
  const [panelPhotoName, setPanelPhotoName] = useState<string>('');
  const [panelSubmitting, setPanelSubmitting] = useState<boolean>(false);
  const [panelUploading, setPanelUploading] = useState<boolean>(false);
  const panelFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeJobs.length === 0) {
      if (selectedJobId) setSelectedJobId('');
      return;
    }
    const stillActive = activeJobs.find((j) => j.id === selectedJobId);
    if (!stillActive) {
      setSelectedJobId(activeJobs[0].id);
      setPanelPct(getJobProgressPct(activeJobs[0]));
    }
  }, [activeJobs, selectedJobId]);

  const handleSelectPanelJob = (jobId: string) => {
    setSelectedJobId(jobId);
    const job = activeJobs.find((j) => j.id === jobId);
    if (job) {
      setPanelPct(getJobProgressPct(job));
    }
  };

  // Per-job quick progress update state
  const [draftPct, setDraftPct] = useState<Record<string, number>>({});
  const [draftNote, setDraftNote] = useState<Record<string, string>>({});
  const [draftPhoto, setDraftPhoto] = useState<Record<string, string>>({});
  const [draftPhotoName, setDraftPhotoName] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingConfirmId, setDeletingConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const filteredJobs = useMemo(() => {
    return proyekList.filter((p) => {
      const kat = getJobCategory(p);
      if (filterKategori !== 'ALL' && kat !== filterKategori) return false;
      if (filterKategori === 'PLN UP3 Pekalongan' && filterSub !== 'ALL') {
        if (p.sub_kategori !== filterSub) return false;
      }
      return true;
    });
  }, [proyekList, filterKategori, filterSub]);

  const reportsByJobId = useMemo(() => {
    const map = new Map<string, LogProgresPekerjaan[]>();
    for (const r of allLogs) {
      const key = r.proyek_id;
      if (!key) continue;
      const arr = map.get(key) || [];
      arr.push(r);
      map.set(key, arr);
    }
    return map;
  }, [allLogs]);

  const stats = useMemo(() => {
    const total = proyekList.length;
    let running = 0;
    let readyConfirm = 0;
    let completed = 0;
    let sumPct = 0;
    for (const p of proyekList) {
      const pct = getJobProgressPct(p);
      sumPct += pct;
      if (p.status === 'Selesai') {
        completed += 1;
      } else if (pct >= 100) {
        readyConfirm += 1;
      } else {
        running += 1;
      }
    }
    const avgPct = total > 0 ? Math.round(sumPct / total) : 0;
    return { total, running, readyConfirm, completed, avgPct };
  }, [proyekList]);

  const handleSelectPanelPhoto = async (file?: File) => {
    if (!file) return;
    setPanelUploading(true);
    try {
      const url = await compressProofImage(file);
      setPanelPhoto(url);
      setPanelPhotoName(file.name);
      onNotify(`Foto bukti "${file.name}" siap dikirim.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setPanelUploading(false);
    }
  };

  const handleSubmitTopPanel = async (e: React.FormEvent) => {
    e.preventDefault();
    const job = activeJobs.find((j) => j.id === selectedJobId);
    if (!job) {
      onNotify('Pilih pekerjaan yang sedang dikerjakan terlebih dahulu.', 'error');
      return;
    }
    const pct = clampPct(panelPct);
    const note = panelNote.trim() || `Laporan progres lapangan oleh ${user.nama_lengkap}: ${pct}%.`;

    setPanelSubmitting(true);
    try {
      await apiFetch(`/api/proyek/${job.id}/progres`, {
        method: 'POST',
        token,
        body: {
          progres_persen: pct,
          catatan: note,
          foto_url: panelPhoto || undefined,
          mandor_nama: user.nama_lengkap,
        },
      });
      setPanelNote('');
      setPanelPhoto('');
      setPanelPhotoName('');
      if (panelFileRef.current) panelFileRef.current.value = '';
      setExpandedId(job.id);
      await onRefresh();
      onNotify(
        pct >= 100
          ? `Pekerjaan "${job.nama_pelanggan || job.nama_proyek}" mencapai 100% (Selesai Otomatis)! Laporan terkirim ke Manager Teknik & Staf Teknik dan masuk ke Log Admin Kantor.`
          : `Laporan progres ${pct}% untuk "${job.nama_pelanggan || job.nama_proyek}" terkirim real-time ke Staf Teknik & Manager Teknik.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setPanelSubmitting(false);
    }
  };

  const handleSelectPhoto = async (jobId: string, file?: File) => {
    if (!file) return;
    setUploadingId(jobId);
    try {
      const url = await compressProofImage(file);
      setDraftPhoto((prev) => ({ ...prev, [jobId]: url }));
      setDraftPhotoName((prev) => ({ ...prev, [jobId]: file.name }));
      onNotify(`Foto bukti "${file.name}" siap diunggah.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const handleSaveProgress = async (job: Proyek) => {
    const pct = clampPct(
      draftPct[job.id] !== undefined ? draftPct[job.id] : getJobProgressPct(job)
    );
    const note = (draftNote[job.id] || '').trim() || `Update progres lapangan menjadi ${pct}%.`;

    setSubmittingId(job.id);
    try {
      await apiFetch(`/api/proyek/${job.id}/progres`, {
        method: 'POST',
        token,
        body: {
          progres_persen: pct,
          catatan: note,
          foto_url: draftPhoto[job.id] || undefined,
          mandor_nama: user.nama_lengkap,
        },
      });
      setDraftNote((prev) => ({ ...prev, [job.id]: '' }));
      setDraftPhoto((prev) => ({ ...prev, [job.id]: '' }));
      setDraftPhotoName((prev) => ({ ...prev, [job.id]: '' }));
      const inputEl = fileInputRefs.current[job.id];
      if (inputEl) inputEl.value = '';
      await onRefresh();
      onNotify(
        pct >= 100
          ? `Pekerjaan "${job.nama_pelanggan || job.nama_proyek}" mencapai 100% (Selesai Otomatis) & masuk Log Admin Kantor.`
          : `Laporan progres ${pct}% untuk "${job.nama_pelanggan || job.nama_proyek}" terkirim real-time.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleConfirmComplete = async (job: Proyek) => {
    setConfirmingId(job.id);
    try {
      await apiFetch(`/api/proyek/${job.id}/progres`, {
        method: 'POST',
        token,
        body: {
          progres_persen: 100,
          catatan:
            job.catatan_progres_terakhir ||
            'Dikonfirmasi Selesai 100% oleh Manager Teknik dan diteruskan ke Log Pekerjaan Selesai Admin Kantor.',
          confirm_selesai: true,
        },
      });
      await onRefresh();
      onNotify(
        `Pekerjaan "${job.nama_pelanggan || job.nama_proyek}" resmi dikonfirmasi Selesai 100% dan tercatat di Log Admin Kantor.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleDeleteCompletedJob = async (job: Proyek) => {
    setDeletingId(job.id);
    try {
      await apiFetch(`/api/proyek/${job.id}`, {
        method: 'DELETE',
        token,
      });
      setDeletingConfirmId(null);
      await onRefresh();
      onNotify(
        `Pekerjaan "${job.nama_pelanggan || job.nama_proyek}" dihapus dari daftar aktif. Arsip Log Pekerjaan Selesai di Admin Kantor tetap aman.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const selectedPanelJob = activeJobs.find((j) => j.id === selectedJobId);

  return (
    <div className="space-y-5">
      <FeatureHeader
        title="Progres Pekerjaan Real-Time"
        subtitle="Alur laporan progres lapangan Mandor → pemantauan real-time Staf & Manager Teknik → konfirmasi selesai ke Log Admin Kantor"
        icon={TrendingUp}
        user={user}
      />

      {/* 4 Kartu KPI Progres (grid-cols-1 mobile -> 4 kolom desktop) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Total Pekerjaan
            </span>
            <Building2 className="w-4 h-4 text-[#E2E8F0] shrink-0" />
          </div>
          <p className="relative z-10 text-2xl sm:text-3xl font-bold dark-metallic-number">
            {stats.total}
          </p>
          <p className="relative z-10 text-[11px] text-[#94A3B8]">
            Rata-rata progres {stats.avgPct}%
          </p>
        </div>

        <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Sedang Berjalan
            </span>
            <Gauge className="w-4 h-4 text-amber-400 shrink-0" />
          </div>
          <p className="relative z-10 text-2xl sm:text-3xl font-bold dark-metallic-number">
            {stats.running}
          </p>
          <p className="relative z-10 text-[11px] text-[#94A3B8]">
            Aktif dikerjakan tim lapangan
          </p>
        </div>

        <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Siap Konfirmasi 100%
            </span>
            <Clock className="w-4 h-4 text-sky-400 shrink-0" />
          </div>
          <p className="relative z-10 text-2xl sm:text-3xl font-bold dark-metallic-number">
            {stats.readyConfirm}
          </p>
          <p className="relative z-10 text-[11px] text-[#94A3B8]">
            Progres 100% menunggu ACC Manager Teknik
          </p>
        </div>

        <div className="dark-metallic-card h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Selesai Terkonfirmasi
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
          <p className="relative z-10 text-2xl sm:text-3xl font-bold dark-metallic-number">
            {stats.completed}
          </p>
          <p className="relative z-10 text-[11px] text-[#94A3B8]">
            Masuk arsip Log Pekerjaan Selesai Admin Kantor
          </p>
        </div>
      </section>

      {/* PANEL INPUT PROGRES PEKERJAAN REAL-TIME (KHUSUS MANDOR / TIM TEKNIK AKTIF) */}
      {canUpdateProgress && (
        <section className="dark-metallic-card p-4 sm:p-6 space-y-4">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
            <div className="space-y-0.5">
              <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
                <Gauge className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Input Laporan Progres Pekerjaan Real-Time</span>
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Pilih pekerjaan aktif, ubah angka persentase progres (0%–100%), dan ketik perkembangan lapangan untuk dikirim langsung ke Staf Teknik &amp; Manager Teknik.
              </p>
            </div>
            <span className="dark-metallic-number text-2xl font-extrabold font-mono-num">
              {clampPct(panelPct)}%
            </span>
          </div>

          {activeJobs.length === 0 ? (
            <div className="relative z-10 neu-inset p-4 rounded-2xl text-xs text-[#94A3B8]">
              Seluruh pekerjaan saat ini sudah berstatus Selesai. Tambahkan pekerjaan baru pada tab Penambahan Pekerjaan jika ada penugasan baru.
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitTopPanel(e)} className="relative z-10 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Pilihan Pekerjaan Aktif */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="mandor-select-proyek"
                    className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]"
                  >
                    Pilih Pekerjaan Aktif
                  </label>
                  <select
                    id="mandor-select-proyek"
                    value={selectedJobId}
                    onChange={(e) => handleSelectPanelJob(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-500/40 text-xs sm:text-sm font-bold text-[#F8FAFC] outline-none focus:border-slate-300"
                  >
                    {activeJobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.kode_proyek} — {j.nama_pelanggan || j.nama_proyek} ({getJobProgressPct(j)}%)
                      </option>
                    ))}
                  </select>
                  {selectedPanelJob && (
                    <p className="text-[11px] text-[#94A3B8]">
                      {getJobCategory(selectedPanelJob)}
                      {selectedPanelJob.sub_kategori ? ` · ${selectedPanelJob.sub_kategori}` : ''} ·{' '}
                      {selectedPanelJob.jenis_pekerjaan || selectedPanelJob.nama_proyek} · Lokasi:{' '}
                      {selectedPanelJob.lokasi}
                    </p>
                  )}
                </div>

                {/* Editable Persentase Progres + Slider + Preset Cepat */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="mandor-pct-input"
                      className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]"
                    >
                      Edit Persentase Progres (0% – 100%)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="mandor-pct-input"
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={panelPct}
                        onChange={(e) => setPanelPct(clampPct(Number(e.target.value)))}
                        className="w-20 min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-500/50 text-center text-sm font-extrabold font-mono-num text-[#F8FAFC] outline-none focus:border-slate-200"
                      />
                      <span className="text-sm font-extrabold text-[#CBD5E1]">%</span>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={panelPct}
                    onChange={(e) => setPanelPct(clampPct(Number(e.target.value)))}
                    aria-label="Slider persentase progres pekerjaan"
                    className="w-full accent-slate-200 cursor-pointer"
                  />

                  <div className="grid grid-cols-5 gap-2">
                    {PROGRESS_PRESETS.map((val) => {
                      const active = clampPct(panelPct) === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setPanelPct(val)}
                          className={`min-h-[38px] py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer transition-transform active:scale-[0.97] ${
                            active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {val}%
                        </button>
                      );
                    })}
                  </div>
                  {clampPct(panelPct) >= 100 && (
                    <p className="text-[11px] font-bold text-emerald-300">
                      Progres 100% akan otomatis menandai pekerjaan Selesai, mengirim laporan ke Manager Teknik &amp; Staf Teknik, dan masuk Log Admin Kantor.
                    </p>
                  )}
                </div>
              </div>

              {/* Catatan Perkembangan Lapangan */}
              <div className="space-y-1.5">
                <label
                  htmlFor="mandor-progress-note"
                  className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]"
                >
                  Uraian / Catatan Perkembangan Pekerjaan Lapangan
                </label>
                <textarea
                  id="mandor-progress-note"
                  rows={2}
                  value={panelNote}
                  onChange={(e) => setPanelNote(e.target.value)}
                  placeholder="Contoh: Penanaman 4 titik tiang JTM selesai, penarikan kabel 350m beres, lanjut pemasangan trafo besok pagi (cuaca cerah)..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/85 border border-slate-500/40 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none focus:border-slate-300"
                />
              </div>

              {/* Foto Bukti & Tombol Putih 3D Kirim */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={panelFileRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handleSelectPanelPhoto(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={panelUploading}
                    onClick={() => panelFileRef.current?.click()}
                    className="btn-neu min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="truncate max-w-[190px]">
                      {panelUploading
                        ? 'Memproses foto...'
                        : panelPhotoName || 'Unggah Foto Bukti (Opsional)'}
                    </span>
                  </button>
                  {panelPhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setPanelPhoto('');
                        setPanelPhotoName('');
                        if (panelFileRef.current) panelFileRef.current.value = '';
                      }}
                      className="btn-neu min-h-[40px] px-2.5 !rounded-xl text-rose-400 cursor-pointer"
                      title="Hapus foto bukti"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={panelSubmitting}
                  className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>
                    {panelSubmitting ? 'Mengirim...' : 'Kirim Laporan Progres Real-Time'}
                  </span>
                </button>
              </div>

              {panelPhoto && (
                <div className="rounded-xl border border-slate-600/40 bg-slate-950/60 p-2 inline-block">
                  <img
                    src={panelPhoto}
                    alt="Preview foto bukti lapangan"
                    className="max-h-32 w-auto rounded-lg object-contain"
                  />
                </div>
              )}
            </form>
          )}
        </section>
      )}

      {/* Filter Kategori Pemberi Kerja */}
      <section className="dark-metallic-card p-4 space-y-3">
        <div className="relative z-10 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => {
              setFilterKategori('ALL');
              setFilterSub('ALL');
            }}
            className={`shrink-0 min-h-[38px] px-4 py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer ${
              filterKategori === 'ALL' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
            }`}
          >
            Semua ({proyekList.length})
          </button>
          {PEMBERI_KERJA_LIST.map((kat) => {
            const count = proyekList.filter((p) => getJobCategory(p) === kat).length;
            const active = filterKategori === kat;
            return (
              <button
                key={kat}
                type="button"
                onClick={() => {
                  setFilterKategori(kat);
                  setFilterSub('ALL');
                }}
                className={`shrink-0 min-h-[38px] px-4 py-1.5 !rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                  active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                {kat} ({count})
              </button>
            );
          })}
        </div>

        {filterKategori === 'PLN UP3 Pekalongan' && (
          <div className="relative z-10 pt-2 border-t border-slate-400/15 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterSub('ALL')}
              className={`min-h-[34px] px-3 py-1 !rounded-lg text-[11px] font-extrabold cursor-pointer ${
                filterSub === 'ALL' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
              }`}
            >
              Semua Sub
            </button>
            {PLN_SUB_KATEGORI_LIST.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setFilterSub(sub)}
                className={`min-h-[34px] px-3 py-1 !rounded-lg text-[11px] font-extrabold cursor-pointer ${
                  filterSub === sub ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Daftar Kartu Progres Pekerjaan Real-Time */}
      {filteredJobs.length === 0 ? (
        <div className="dark-metallic-card p-8 text-center space-y-2">
          <TrendingUp className="relative z-10 w-8 h-8 text-[#94A3B8] mx-auto" />
          <p className="relative z-10 text-sm font-extrabold text-[#F8FAFC]">
            Belum ada pekerjaan pada filter ini.
          </p>
          <p className="relative z-10 text-xs text-[#94A3B8]">
            Tambahkan pekerjaan baru di tab Penambahan Pekerjaan agar otomatis tampil real-time di sini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredJobs.map((job) => {
            const pct = getJobProgressPct(job);
            const isDone = job.status === 'Selesai';
            const isExpanded = expandedId === job.id;
            const jobReports = reportsByJobId.get(job.id) || [];
            const latestReport = jobReports[0];
            const mats = Array.isArray(job.material_pln) ? job.material_pln : [];
            const selectedPct = clampPct(
              draftPct[job.id] !== undefined ? draftPct[job.id] : pct
            );
            const latestMandor =
              job.mandor_pelapor ||
              latestReport?.mandor_nama ||
              latestReport?.pelapor_nama ||
              job.mandor_ditugaskan ||
              '-';
            const latestCat = job.catatan_progres_terakhir || latestReport?.catatan;

            return (
              <article key={job.id} className="dark-metallic-card p-4 sm:p-6 space-y-4">
                {/* Header Kartu */}
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono-num font-extrabold text-sky-300">
                        {job.kode_proyek}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border border-slate-500/40 bg-slate-800/80 text-[#E2E8F0]">
                        {getJobCategory(job)}
                        {job.sub_kategori ? ` · ${job.sub_kategori}` : ''}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                          isDone
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : pct >= 100
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        {isDone
                          ? 'Selesai 100% (Terkonfirmasi)'
                          : pct >= 100
                            ? 'Menunggu Konfirmasi Manager Teknik'
                            : job.status}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                      {job.nama_pelanggan || job.nama_proyek}
                    </h3>
                    <p className="text-xs font-semibold text-[#CBD5E1]">
                      {job.jenis_pekerjaan || job.nama_proyek}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Lokasi: {job.lokasi} · Mandor: <strong className="text-[#E2E8F0]">{latestMandor}</strong> ·{' '}
                      {jobReports.length} laporan real-time · Update{' '}
                      {formatTanggal(job.updated_at || job.created_at)}
                    </p>
                  </div>

                  {/* Persentase & Tombol Aksi */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                        Progres Fisik
                      </p>
                      <p className="text-2xl sm:text-3xl font-bold dark-metallic-number leading-none font-mono-num">
                        {pct}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : job.id)}
                      className="btn-neu min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Tutup Detail' : 'Detail & Update'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Progress Bar 0-100% */}
                <div className="relative z-10 space-y-2">
                  <div className="w-full h-3.5 rounded-full bg-slate-900/90 border border-slate-700/60 overflow-hidden p-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isDone
                          ? 'bg-gradient-to-r from-emerald-500 to-emerald-300'
                          : pct >= 75
                            ? 'bg-gradient-to-r from-sky-400 to-white'
                            : 'bg-gradient-to-r from-[#94A3B8] to-[#FFFFFF]'
                      }`}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>

                  {/* Ringkasan Laporan Terakhir Mandor (langsung terlihat oleh Staf & Manager Teknik) */}
                  {latestCat && (
                    <div className="neu-inset rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0 flex items-start gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                        <p className="text-[#E2E8F0]">
                          <strong className="text-sky-300">{latestMandor}:</strong> {latestCat}
                        </p>
                      </div>
                      {latestReport && (
                        <span className="text-[10px] text-[#94A3B8] font-mono-num shrink-0">
                          {formatTanggal(latestReport.tanggal)} · {latestReport.waktu}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Konfirmasi Pekerjaan Selesai (Manager Teknik) & Tombol Hapus Pekerjaan 100% (Manager Teknik & Staf Teknik) */}
                  {((isManagerTeknik && !isDone) || (canDeleteCompleted && (pct >= 100 || isDone))) && (
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-emerald-300">
                        {isDone || pct >= 100
                          ? 'Progres telah mencapai 100% (Selesai & Tercatat di Log Admin Kantor). Anda dapat menghapus kartu ini agar daftar aktif tetap rapi.'
                          : 'Jika pekerjaan lapangan sudah tuntas 100%, Manager Teknik dapat mengonfirmasi selesai.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {isManagerTeknik && !isDone && (
                          <button
                            type="button"
                            disabled={confirmingId === job.id}
                            onClick={() => void handleConfirmComplete(job)}
                            className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {confirmingId === job.id
                                ? 'Mengonfirmasi...'
                                : 'Konfirmasi Pekerjaan Selesai'}
                            </span>
                          </button>
                        )}

                        {canDeleteCompleted && (pct >= 100 || isDone) && (
                          deletingConfirmId === job.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingId === job.id}
                                onClick={() => void handleDeleteCompletedJob(job)}
                                className="btn-silver-neu-3d min-h-[40px] px-4 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 text-rose-700 cursor-pointer disabled:opacity-60"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {deletingId === job.id ? 'Menghapus...' : 'Ya, Hapus dari Aktif'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === job.id}
                                onClick={() => setDeletingConfirmId(null)}
                                className="btn-neu min-h-[40px] px-3 py-1.5 !rounded-xl text-xs font-bold text-[#CBD5E1] cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeletingConfirmId(job.id)}
                              className="btn-neu min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 text-rose-300 border border-rose-500/35 hover:border-rose-400/60 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Hapus Pekerjaan</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Lampiran File SPK, Gambar, Reservasi, Surat Jalan */}
                {(job.file_spk ||
                  job.file_gambar_pekerjaan ||
                  job.file_reservasi ||
                  job.file_surat_jalan) && (
                  <div className="relative z-10 flex flex-wrap items-center gap-2 pt-1">
                    <AttachmentLink
                      label="SPK"
                      dataUrl={job.file_spk}
                      fileName={job.file_spk_nama}
                    />
                    <AttachmentLink
                      label="Gambar Pekerjaan"
                      dataUrl={job.file_gambar_pekerjaan}
                      fileName={job.file_gambar_pekerjaan_nama}
                    />
                    <AttachmentLink
                      label="Reservasi"
                      dataUrl={job.file_reservasi}
                      fileName={job.file_reservasi_nama}
                    />
                    <AttachmentLink
                      label="Surat Jalan"
                      dataUrl={job.file_surat_jalan}
                      fileName={job.file_surat_jalan_nama}
                    />
                  </div>
                )}

                {/* Detail Expandable: Panel Update Cepat + Material PLN + Feed Laporan Real-Time */}
                {isExpanded && (
                  <div className="relative z-10 space-y-4 pt-2 border-t border-slate-400/15">
                    {isLadenRole && !isDone && (
                      <div className="neu-inset rounded-2xl p-3.5 border border-sky-500/30 bg-sky-500/10 text-xs text-sky-200 leading-relaxed">
                        Input persentase progres pekerjaan (0%–100%) dikelola langsung oleh akun <strong>Mandor</strong>. Tugas utama akun <strong>Laden</strong> adalah mengirim laporan tim, material &amp; alat melalui tab <strong>Persiapan Keberangkatan</strong>.
                      </div>
                    )}

                    {/* Panel Update Progres Cepat Inline (Editable % + Slider + Presets 10..100) */}
                    {canUpdateProgress && !isDone && (
                      <div className="neu-inset rounded-2xl p-4 sm:p-5 space-y-3.5 border border-slate-500/35">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs sm:text-sm font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
                              <Gauge className="w-4 h-4 text-sky-300 shrink-0" />
                              <span>Update Progres Pekerjaan Ini (Real-Time)</span>
                            </h4>
                            <p className="text-[11px] text-[#94A3B8]">
                              Ketik angka persentase atau pilih preset, tulis catatan perkembangan, dan unggah foto bukti.
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={1}
                              value={selectedPct}
                              onChange={(e) =>
                                setDraftPct((prev) => ({
                                  ...prev,
                                  [job.id]: clampPct(Number(e.target.value)),
                                }))
                              }
                              aria-label={`Persentase progres ${job.nama_pelanggan || job.nama_proyek}`}
                              className="w-20 min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-500/50 text-center text-sm font-extrabold font-mono-num text-[#F8FAFC] outline-none focus:border-slate-200"
                            />
                            <span className="text-sm font-extrabold text-[#CBD5E1]">%</span>
                          </div>
                        </div>

                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={selectedPct}
                          onChange={(e) =>
                            setDraftPct((prev) => ({
                              ...prev,
                              [job.id]: clampPct(Number(e.target.value)),
                            }))
                          }
                          aria-label={`Slider progres ${job.nama_pelanggan || job.nama_proyek}`}
                          className="w-full accent-slate-200 cursor-pointer"
                        />

                        {/* Tombol Preset 10%, 25%, 50%, 75%, 100% */}
                        <div className="grid grid-cols-5 gap-2">
                          {PROGRESS_PRESETS.map((val) => {
                            const active = selectedPct === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                onClick={() =>
                                  setDraftPct((prev) => ({ ...prev, [job.id]: val }))
                                }
                                className={`min-h-[38px] py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer transition-transform active:scale-[0.97] ${
                                  active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                                }`}
                              >
                                {val}%
                              </button>
                            );
                          })}
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-[#94A3B8]">
                            Catatan Perkembangan Lapangan
                          </label>
                          <textarea
                            rows={2}
                            value={draftNote[job.id] || ''}
                            onChange={(e) =>
                              setDraftNote((prev) => ({ ...prev, [job.id]: e.target.value }))
                            }
                            placeholder="Contoh: Pemasangan tiang & penarikan kabel TIC selesai, tinggal penyambungan SR..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-600/40 text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/50 outline-none focus:border-slate-300"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              ref={(el) => {
                                fileInputRefs.current[job.id] = el;
                              }}
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) =>
                                void handleSelectPhoto(job.id, e.target.files?.[0])
                              }
                              className="hidden"
                            />
                            <button
                              type="button"
                              disabled={uploadingId === job.id}
                              onClick={() => fileInputRefs.current[job.id]?.click()}
                              className="btn-neu min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                            >
                              <Camera className="w-4 h-4 text-sky-300 shrink-0" />
                              <span className="truncate max-w-[180px]">
                                {uploadingId === job.id
                                  ? 'Memproses...'
                                  : draftPhotoName[job.id] || 'Unggah Foto Bukti'}
                              </span>
                            </button>
                            {draftPhoto[job.id] && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDraftPhoto((prev) => ({ ...prev, [job.id]: '' }));
                                  setDraftPhotoName((prev) => ({ ...prev, [job.id]: '' }));
                                  const el = fileInputRefs.current[job.id];
                                  if (el) el.value = '';
                                }}
                                className="btn-neu min-h-[40px] px-2.5 !rounded-xl text-rose-400 cursor-pointer"
                                title="Hapus foto"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={submittingId === job.id}
                            onClick={() => void handleSaveProgress(job)}
                            className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                          >
                            <Send className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {submittingId === job.id
                                ? 'Mengirim...'
                                : 'Kirim Laporan Progres Real-Time'}
                            </span>
                          </button>
                        </div>

                        {draftPhoto[job.id] && (
                          <div className="rounded-xl border border-slate-600/40 bg-slate-950/60 p-2 inline-block">
                            <img
                              src={draftPhoto[job.id]}
                              alt="Preview bukti progres"
                              className="max-h-32 w-auto rounded-lg object-contain"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Daftar Material PLN */}
                    <div className="neu-inset rounded-2xl p-4 space-y-2.5 border border-slate-600/30">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0] flex items-center gap-1.5">
                        <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Daftar Material PLN ({mats.length})</span>
                      </h4>
                      {mats.length === 0 ? (
                        <p className="text-xs text-[#94A3B8]">
                          Belum ada daftar Material PLN pada pekerjaan ini.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[420px] text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-600/35 text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                                <th className="py-2 px-2 w-8 text-center">#</th>
                                <th className="py-2 px-2">Nama Material</th>
                                <th className="py-2 px-2 w-28">Jumlah</th>
                                <th className="py-2 px-2 w-40">Status Barang</th>
                              </tr>
                            </thead>
                            <tbody>
                              {mats.map((m, idx) => (
                                <tr
                                  key={m.id || idx}
                                  className="border-b border-slate-700/25 last:border-b-0"
                                >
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
                                      className={`inline-flex px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold ${getMaterialBadgeClass(m.status_barang)}`}
                                    >
                                      {m.status_barang}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Preview Gambar Pekerjaan */}
                    {job.file_gambar_pekerjaan?.startsWith('data:image/') && (
                      <div className="neu-inset rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-3 border border-slate-600/30">
                        <img
                          src={job.file_gambar_pekerjaan}
                          alt={job.file_gambar_pekerjaan_nama || 'Gambar Pekerjaan'}
                          className="max-h-36 w-auto rounded-xl object-contain border border-slate-700/60"
                        />
                        <div className="space-y-1 text-xs">
                          <p className="font-extrabold text-[#F8FAFC]">Lampiran Gambar Pekerjaan</p>
                          <p className="text-[#94A3B8]">
                            {job.file_gambar_pekerjaan_nama || 'gambar_pekerjaan.jpg'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Riwayat Laporan Progres Real-Time Mandor */}
                    <div className="neu-inset rounded-2xl p-4 space-y-3 border border-slate-600/30">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#E2E8F0] flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-sky-300 shrink-0" />
                        <span>Riwayat Progres Real-Time Mandor ({jobReports.length})</span>
                      </h4>
                      {jobReports.length === 0 ? (
                        <p className="text-xs text-[#94A3B8]">
                          Belum ada laporan progres masuk dari Mandor untuk pekerjaan ini.
                        </p>
                      ) : (
                        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                          {jobReports.map((rep) => (
                            <div
                              key={rep.id}
                              className="rounded-xl bg-slate-900/70 border border-slate-700/40 p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-xs font-extrabold text-[#F8FAFC]">
                                    {rep.pelapor_nama}
                                  </span>
                                  <span className="ml-2 text-[10px] font-bold text-[#94A3B8]">
                                    ({ROLE_LABELS[rep.pelapor_role] || rep.pelapor_role})
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="dark-metallic-number text-xs font-extrabold font-mono-num">
                                    {rep.progres_persen}%
                                  </span>
                                  <span className="text-[10px] text-[#94A3B8]">
                                    {formatTanggal(rep.tanggal)} · {rep.waktu}
                                  </span>
                                </div>
                              </div>
                              <p className="text-xs text-[#CBD5E1]">{rep.catatan}</p>
                              {rep.foto_url && (
                                <a
                                  href={rep.foto_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-block rounded-lg overflow-hidden border border-slate-700/60"
                                >
                                  <img
                                    src={rep.foto_url}
                                    alt="Foto bukti progres"
                                    className="max-h-32 w-auto object-cover"
                                  />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Tabel Log Pekerjaan Selesai (Terkonfirmasi Manager Teknik) + Siap Cetak Word, PDF, Excel */}
      {showCompletedLogTable && (
        <CompletedJobsLogSection data={data} user={user} onNotify={onNotify} />
      )}
    </div>
  );
};
