import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HardHat,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  isFullAccessRole,
  type AppDataset,
  type LaporanLaden,
  type Proyek,
  type SumberKlien,
  type UserProfile,
} from '../types';
import { formatRupiah, formatTanggal } from '../utils/format';
import {
  DEFAULT_SKEMA_PEMBAYARAN,
  PROYEK_STATUS_BADGE,
  calcProjectProgress,
  formatMiliar,
  getSubBobotTotal,
  isFieldActiveProject,
  isFinanceApproved,
} from '../utils/projectWorkflow';

interface SubDraftRow {
  nama_sub: string;
  bobot_persen: string;
  anggaran_alokasi: string;
  penanggung_jawab: string;
}

interface ProjectApprovalWorkflowPanelProps {
  data: AppDataset;
  user: UserProfile;
  token: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  defaultOpenForm?: boolean;
  compact?: boolean;
  onOpenProyek?: () => void;
}

export const ProjectApprovalWorkflowPanel: React.FC<ProjectApprovalWorkflowPanelProps> = ({
  data,
  user,
  token,
  onRefresh,
  onNotify,
  defaultOpenForm = false,
  compact = false,
  onOpenProyek,
}) => {
  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);
  const laporanLaden = useMemo(() => data.laporan_laden || [], [data.laporan_laden]);

  const role = user.role;
  const isSuperAdmin = isFullAccessRole(role);
  const canCreateProposal = isSuperAdmin || role === 'direktur_teknik';
  const canFinanceApprove = isSuperAdmin || role === 'direktur_keuangan';
  const canDirutApprove = isSuperAdmin || role === 'direktur_utama';
  const canConfirmComplete = isSuperAdmin || role === 'direktur_teknik';
  const canDistribute =
    isSuperAdmin ||
    role === 'kepala_mandor' ||
    role === 'mandor' ||
    role === 'direktur_teknik';

  const [showForm, setShowForm] = useState(defaultOpenForm && canCreateProposal);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Stage filter tabs
  const counts = useMemo(() => {
    const menungguDirkeu = proyekList.filter((p) => p.status === 'Menunggu Dirkeu').length;
    const menungguDirut = proyekList.filter((p) => p.status === 'Menunggu Dirut').length;
    const perluRevisi = proyekList.filter((p) => p.status === 'Perlu Revisi').length;
    const lapangan = proyekList.filter((p) => isFieldActiveProject(p)).length;
    return { menungguDirkeu, menungguDirut, perluRevisi, lapangan };
  }, [proyekList]);

  const initialStage = useMemo(() => {
    if (role === 'direktur_keuangan' && counts.menungguDirkeu > 0) return 'dirkeu';
    if (role === 'direktur_utama' && counts.menungguDirut > 0) return 'dirut';
    if ((role === 'kepala_mandor' || role === 'mandor') && counts.lapangan > 0) return 'lapangan';
    if (role === 'direktur_teknik' && counts.perluRevisi > 0) return 'revisi';
    return 'semua';
  }, [role, counts.menungguDirkeu, counts.menungguDirut, counts.lapangan, counts.perluRevisi]);

  const [stageTab, setStageTab] = useState<'semua' | 'dirkeu' | 'dirut' | 'revisi' | 'lapangan'>(
    initialStage
  );
  const userPickedTabRef = React.useRef(false);

  const selectStage = (next: 'semua' | 'dirkeu' | 'dirut' | 'revisi' | 'lapangan') => {
    userPickedTabRef.current = true;
    setStageTab(next);
  };

  React.useEffect(() => {
    if (!userPickedTabRef.current) {
      setStageTab(initialStage);
    }
  }, [initialStage]);

  // Form Tahap 1 — Terima & Ajukan Proyek Baru
  const [namaProyek, setNamaProyek] = useState('');
  const [sumberKlien, setSumberKlien] = useState<SumberKlien>('PLN');
  const [namaKlien, setNamaKlien] = useState('PT PLN (Persero)');
  const [lokasi, setLokasi] = useState('');
  const [skemaPembayaran, setSkemaPembayaran] = useState(DEFAULT_SKEMA_PEMBAYARAN);
  const [nilaiKontrak, setNilaiKontrak] = useState('');
  const [estimasiBiaya, setEstimasiBiaya] = useState('');
  const [targetSelesai, setTargetSelesai] = useState('');
  const [catatanDirtek, setCatatanDirtek] = useState('');
  const [subRows, setSubRows] = useState<SubDraftRow[]>([
    { nama_sub: 'Survey, Perizinan & Stake-Out Jalur', bobot_persen: '20', anggaran_alokasi: '', penanggung_jawab: 'Kepala Mandor' },
    { nama_sub: 'Pekerjaan Konstruksi & Pemasangan Utama', bobot_persen: '55', anggaran_alokasi: '', penanggung_jawab: 'Mandor Lapangan' },
    { nama_sub: 'Pengujian, Komisioning & Serah Terima', bobot_persen: '25', anggaran_alokasi: '', penanggung_jawab: 'Direktur Teknik' },
  ]);

  // Inline note inputs per project
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  // Distribution drafts per project
  const [mandorById, setMandorById] = useState<Record<string, string>>({});
  const [crewById, setCrewById] = useState<Record<string, string[]>>({});
  const [expandedDistId, setExpandedDistId] = useState<string | null>(null);
  // Resubmit drafts
  const [resubmitEstById, setResubmitEstById] = useState<Record<string, string>>({});
  const [resubmitNoteById, setResubmitNoteById] = useState<Record<string, string>>({});

  // Candidate Mandor & Karyawan Lapangan
  const fieldWorkerCandidates = useMemo(() => {
    const names = new Set<string>();
    const mandorList: string[] = [];
    const crewList: string[] = [];
    for (const m of data.rotasi_mandor?.anggota || []) {
      if (!m.nama || names.has(m.nama)) continue;
      names.add(m.nama);
      if (m.is_mandor_aktif) mandorList.unshift(m.nama);
      else mandorList.push(m.nama);
      crewList.push(m.nama);
    }
    for (const w of data.pekerja_lapangan || []) {
      if (!w.nama || names.has(w.nama)) continue;
      names.add(w.nama);
      if (w.peran_hari_ini === 'mandor' || w.base_role === 'mandor') mandorList.unshift(w.nama);
      else mandorList.push(w.nama);
      crewList.push(w.nama);
    }
    if (mandorList.length === 0) mandorList.push('Joko Susilo');
    return { mandorList, crewList };
  }, [data.rotasi_mandor, data.pekerja_lapangan]);

  const latestReportByProyek = useMemo(() => {
    const map = new Map<string, LaporanLaden>();
    for (const rep of laporanLaden) {
      if (!map.has(rep.proyek_id)) {
        map.set(rep.proyek_id, rep);
      }
    }
    return map;
  }, [laporanLaden]);

  const totalBobotDraft = useMemo(
    () => getSubBobotTotal(subRows.map((r) => ({ bobot_persen: Number(r.bobot_persen) || 0 }))),
    [subRows]
  );

  const numericKontrak = Number(nilaiKontrak) || 0;
  const numericEstimasi = Number(estimasiBiaya) || 0;
  const rasioBiaya =
    numericKontrak > 0 && numericEstimasi > 0
      ? Math.round((numericEstimasi / numericKontrak) * 1000) / 10
      : null;

  const filteredProyek = useMemo(() => {
    if (stageTab === 'dirkeu') return proyekList.filter((p) => p.status === 'Menunggu Dirkeu');
    if (stageTab === 'dirut') return proyekList.filter((p) => p.status === 'Menunggu Dirut');
    if (stageTab === 'revisi') return proyekList.filter((p) => p.status === 'Perlu Revisi');
    if (stageTab === 'lapangan') return proyekList.filter((p) => isFieldActiveProject(p));
    return proyekList;
  }, [proyekList, stageTab]);

  const visibleProyek = compact ? filteredProyek.slice(0, 6) : filteredProyek;

  const handleSelectSumber = (src: SumberKlien) => {
    setSumberKlien(src);
    if (src === 'PLN' && (!namaKlien || namaKlien === 'Perusahaan Swasta')) {
      setNamaKlien('PT PLN (Persero)');
    } else if (src === 'Perusahaan Swasta / Lainnya' && namaKlien === 'PT PLN (Persero)') {
      setNamaKlien('');
    }
  };

  const handleAddSubRow = () => {
    setSubRows((prev) => [
      ...prev,
      { nama_sub: '', bobot_persen: '10', anggaran_alokasi: '', penanggung_jawab: 'Mandor Lapangan' },
    ]);
  };

  const handleRemoveSubRow = (idx: number) => {
    setSubRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleUpdateSubRow = (idx: number, patch: Partial<SubDraftRow>) => {
    setSubRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSubmitProyekBaru = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSubs = subRows.filter((r) => r.nama_sub.trim());
    if (!namaProyek.trim() || !lokasi.trim()) {
      onNotify('Nama proyek dan lokasi wajib diisi.', 'error');
      return;
    }
    if (!Number.isFinite(numericKontrak) || numericKontrak <= 0) {
      onNotify('Nilai kontrak (Rp) wajib lebih dari 0.', 'error');
      return;
    }
    if (!Number.isFinite(numericEstimasi) || numericEstimasi <= 0) {
      onNotify('Pengajuan estimasi biaya operasional (Rp) wajib diisi.', 'error');
      return;
    }
    if (cleanedSubs.length === 0) {
      onNotify('Tambahkan minimal 1 rincian sub-pekerjaan.', 'error');
      return;
    }

    setBusyId('create');
    try {
      await apiFetch<Proyek>('/api/proyek', {
        method: 'POST',
        token,
        body: {
          nama_proyek: namaProyek.trim(),
          sumber_klien: sumberKlien,
          klien: namaKlien.trim() || (sumberKlien === 'PLN' ? 'PT PLN (Persero)' : 'Perusahaan Swasta'),
          skema_pembayaran: skemaPembayaran.trim() || DEFAULT_SKEMA_PEMBAYARAN,
          lokasi: lokasi.trim(),
          nilai_kontrak: numericKontrak,
          estimasi_biaya_operasional: numericEstimasi,
          target_selesai: targetSelesai || undefined,
          catatan_dirtek: catatanDirtek.trim() || undefined,
          sub_pekerjaan: cleanedSubs.map((s) => ({
            nama_sub: s.nama_sub.trim(),
            bobot_persen: Math.max(1, Math.min(100, Number(s.bobot_persen) || 10)),
            anggaran_alokasi: Number(s.anggaran_alokasi) || 0,
            penanggung_jawab: s.penanggung_jawab.trim() || 'Mandor Lapangan',
          })),
        },
      });
      setNamaProyek('');
      setLokasi('');
      setNilaiKontrak('');
      setEstimasiBiaya('');
      setTargetSelesai('');
      setCatatanDirtek('');
      setShowForm(false);
      await onRefresh();
      setStageTab('dirkeu');
      onNotify(
        'Proyek baru berhasil diajukan (status: Menunggu Dirkeu) dan langsung tampil real-time di Dashboard Direktur Keuangan & Direktur Utama!'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDirkeuAction = async (proyekId: string, decision: 'approve' | 'revisi' | 'tolak') => {
    const note = (noteById[proyekId] || '').trim();
    if ((decision === 'revisi' || decision === 'tolak') && !note) {
      onNotify('Isi catatan alasan terlebih dahulu sebelum meminta revisi atau menolak.', 'error');
      return;
    }
    setBusyId(`keu-${proyekId}`);
    try {
      await apiFetch(`/api/proyek/${proyekId}/approve-dirkeu`, {
        method: 'PATCH',
        token,
        body: { decision, catatan: note },
      });
      setNoteById((prev) => ({ ...prev, [proyekId]: '' }));
      await onRefresh();
      onNotify(
        decision === 'approve'
          ? 'Estimasi biaya disetujui! Proyek otomatis naik ke antrean Direktur Utama (Menunggu Dirut).'
          : decision === 'revisi'
            ? 'Permintaan revisi terkirim ke Direktur Teknik.'
            : 'Proyek ditolak oleh Direktur Keuangan.'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDirutAction = async (proyek: Proyek, decision: 'approve' | 'revisi' | 'tolak') => {
    if (decision === 'approve' && (!isFinanceApproved(proyek) || proyek.status !== 'Menunggu Dirut')) {
      onNotify(
        'Proyek belum disetujui Direktur Keuangan. Validasi biaya wajib selesai sebelum diserahkan ke Kepala Mandor.',
        'error'
      );
      return;
    }
    const note = (noteById[proyek.id] || '').trim();
    if ((decision === 'revisi' || decision === 'tolak') && !note) {
      onNotify('Isi catatan terlebih dahulu sebelum meminta revisi atau menolak.', 'error');
      return;
    }
    setBusyId(`ut-${proyek.id}`);
    try {
      await apiFetch(`/api/proyek/${proyek.id}/approve-dirut`, {
        method: 'PATCH',
        token,
        body: { decision, catatan: note },
      });
      setNoteById((prev) => ({ ...prev, [proyek.id]: '' }));
      await onRefresh();
      onNotify(
        decision === 'approve'
          ? 'Approval final selesai! Proyek resmi diserahkan ke Kepala Mandor untuk distribusi lapangan.'
          : decision === 'revisi'
            ? 'Permintaan revisi dikirim kembali ke Direktur Teknik.'
            : 'Proyek ditolak oleh Direktur Utama.'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResubmit = async (proyek: Proyek) => {
    setBusyId(`resub-${proyek.id}`);
    try {
      const estRaw = resubmitEstById[proyek.id];
      await apiFetch(`/api/proyek/${proyek.id}/resubmit`, {
        method: 'PATCH',
        token,
        body: {
          estimasi_biaya_operasional:
            estRaw !== undefined && estRaw !== '' ? Number(estRaw) : proyek.estimasi_biaya_operasional,
          catatan_dirtek: (resubmitNoteById[proyek.id] || proyek.catatan_dirtek || '').trim(),
        },
      });
      await onRefresh();
      onNotify('Revisi proyek berhasil dikirim ulang ke antrean Direktur Keuangan.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openDistributionEditor = (proyek: Proyek) => {
    setExpandedDistId((prev) => (prev === proyek.id ? null : proyek.id));
    setMandorById((prev) => ({
      ...prev,
      [proyek.id]: prev[proyek.id] || proyek.mandor_ditugaskan || fieldWorkerCandidates.mandorList[0] || '',
    }));
    setCrewById((prev) => ({
      ...prev,
      [proyek.id]: prev[proyek.id] || proyek.karyawan_ditugaskan || [],
    }));
  };

  const toggleCrewMember = (proyekId: string, name: string) => {
    setCrewById((prev) => {
      const current = prev[proyekId] || [];
      const next = current.includes(name)
        ? current.filter((x) => x !== name)
        : [...current, name];
      return { ...prev, [proyekId]: next };
    });
  };

  const handleDistribute = async (proyek: Proyek) => {
    const selectedMandor = (mandorById[proyek.id] || proyek.mandor_ditugaskan || '').trim();
    if (!selectedMandor) {
      onNotify('Pilih Mandor yang bertanggung jawab untuk proyek ini.', 'error');
      return;
    }
    setBusyId(`dist-${proyek.id}`);
    try {
      await apiFetch(`/api/proyek/${proyek.id}/distribute`, {
        method: 'PATCH',
        token,
        body: {
          mandor_ditugaskan: selectedMandor,
          karyawan_ditugaskan: crewById[proyek.id] || proyek.karyawan_ditugaskan || [],
          apply_to_all_subs: true,
        },
      });
      setExpandedDistId(null);
      await onRefresh();
      onNotify(
        `Proyek ${proyek.kode_proyek} didistribusikan ke Mandor ${selectedMandor} & tim lapangan!`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmSelesai = async (proyek: Proyek) => {
    setBusyId(`done-${proyek.id}`);
    try {
      await apiFetch(`/api/proyek/${proyek.id}/confirm-selesai`, {
        method: 'PATCH',
        token,
        body: {},
      });
      await onRefresh();
      onNotify(
        `Proyek ${proyek.kode_proyek} selesai 100%! Nilai kontrak ${formatRupiah(proyek.nilai_kontrak)} otomatis masuk ke Saldo Rekening & grafik kas.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="dark-metallic-card p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] tracking-tight">
              Alur Persetujuan Proyek Berjenjang &amp; Distribusi Lapangan
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Dir. Teknik Ajukan → Validasi Dir. Keuangan → Approval Final Dir. Utama → Kepala Mandor &amp; Mandor → Laporan Real-Time Laden
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canCreateProposal && (
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showForm ? 'Tutup Form Pengajuan' : 'Terima & Ajukan Proyek Baru'}</span>
            </button>
          )}
          {onOpenProyek && (
            <button
              type="button"
              onClick={onOpenProyek}
              className="btn-neu min-h-[40px] px-3.5 py-2 !rounded-xl text-xs font-bold cursor-pointer"
            >
              Buka Modul Proyek
            </button>
          )}
        </div>
      </div>

      {/* 4-Stage Pipeline Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => selectStage('dirkeu')}
          className={`neu-inset p-3 rounded-2xl text-left border cursor-pointer transition-colors ${
            stageTab === 'dirkeu'
              ? 'border-amber-400/60 bg-amber-500/10'
              : 'border-slate-700/40 hover:border-slate-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              Tahap 2A · Dirkeu
            </span>
            <span className="text-xs font-extrabold font-mono-num text-[#F8FAFC]">
              {counts.menungguDirkeu}
            </span>
          </div>
          <p className="text-xs font-bold text-[#F8FAFC] mt-1 truncate">Menunggu Dir. Keuangan</p>
        </button>

        <button
          type="button"
          onClick={() => selectStage('dirut')}
          className={`neu-inset p-3 rounded-2xl text-left border cursor-pointer transition-colors ${
            stageTab === 'dirut'
              ? 'border-sky-400/60 bg-sky-500/10'
              : 'border-slate-700/40 hover:border-slate-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
              Tahap 2B · Dirut
            </span>
            <span className="text-xs font-extrabold font-mono-num text-[#F8FAFC]">
              {counts.menungguDirut}
            </span>
          </div>
          <p className="text-xs font-bold text-[#F8FAFC] mt-1 truncate">Menunggu Approval Dirut</p>
        </button>

        <button
          type="button"
          onClick={() => selectStage('lapangan')}
          className={`neu-inset p-3 rounded-2xl text-left border cursor-pointer transition-colors ${
            stageTab === 'lapangan'
              ? 'border-emerald-400/60 bg-emerald-500/10'
              : 'border-slate-700/40 hover:border-slate-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
              Tahap 3–4 · Lapangan
            </span>
            <span className="text-xs font-extrabold font-mono-num text-[#F8FAFC]">
              {counts.lapangan}
            </span>
          </div>
          <p className="text-xs font-bold text-[#F8FAFC] mt-1 truncate">Diserahkan &amp; Berjalan</p>
        </button>

        <button
          type="button"
          onClick={() => selectStage(counts.perluRevisi > 0 && stageTab !== 'revisi' ? 'revisi' : 'semua')}
          className={`neu-inset p-3 rounded-2xl text-left border cursor-pointer transition-colors ${
            stageTab === 'semua' || stageTab === 'revisi'
              ? 'border-slate-400/60 bg-slate-500/10'
              : 'border-slate-700/40 hover:border-slate-500/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              {counts.perluRevisi > 0 ? 'Perlu Revisi' : 'Semua Proyek'}
            </span>
            <span className="text-xs font-extrabold font-mono-num text-[#F8FAFC]">
              {counts.perluRevisi > 0 ? `${counts.perluRevisi} / ${proyekList.length}` : proyekList.length}
            </span>
          </div>
          <p className="text-xs font-bold text-[#F8FAFC] mt-1 truncate">
            {counts.perluRevisi > 0 ? 'Revisi / Tampilkan Semua' : 'Tampilkan Semua Tahap'}
          </p>
        </button>
      </div>

      {/* Tahap 1 — Form Terima & Ajukan Proyek Baru (Dirtek & Super Admin) */}
      {showForm && canCreateProposal && (
        <form
          onSubmit={handleSubmitProyekBaru}
          className="neu-inset rounded-2xl p-4 sm:p-5 space-y-4 border border-slate-500/35"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                Tahap 1 · Form Terima &amp; Ajukan Proyek Baru (Direktur Teknik)
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Saat disimpan, status otomatis menjadi <strong className="text-amber-300">Menunggu Dirkeu</strong> dan muncul real-time di Dashboard Direktur Keuangan &amp; Direktur Utama.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold border bg-amber-500/15 text-amber-300 border-amber-500/40">
              Status Awal: Menunggu Dirkeu
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1 md:col-span-2">
              <label className="text-[11px] font-bold text-[#94A3B8]">Nama Proyek *</label>
              <input
                value={namaProyek}
                onChange={(e) => setNamaProyek(e.target.value)}
                required
                placeholder="Contoh: Pembangunan Jaringan SUTM 20kV Koridor Industri Balaraja"
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Lokasi Proyek *</label>
              <input
                value={lokasi}
                onChange={(e) => setLokasi(e.target.value)}
                required
                placeholder="Kota / Kabupaten"
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[#94A3B8]">Sumber Klien *</label>
              <div className="grid grid-cols-2 gap-2">
                {(['PLN', 'Perusahaan Swasta / Lainnya'] as SumberKlien[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectSumber(opt)}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer text-center ${
                      sumberKlien === opt
                        ? 'btn-silver-neu-3d'
                        : 'btn-neu text-[#94A3B8]'
                    }`}
                  >
                    {opt === 'PLN' ? 'PLN' : 'Swasta / Lainnya'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Nama Instansi / Klien</label>
              <input
                value={namaKlien}
                onChange={(e) => setNamaKlien(e.target.value)}
                placeholder={sumberKlien === 'PLN' ? 'PT PLN (Persero) UP3...' : 'Nama Perusahaan Swasta'}
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Skema Pembayaran</label>
              <input
                value={skemaPembayaran}
                onChange={(e) => setSkemaPembayaran(e.target.value)}
                placeholder={DEFAULT_SKEMA_PEMBAYARAN}
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Nilai Kontrak (Rp) *</label>
              <input
                type="number"
                min={1}
                required
                value={nilaiKontrak}
                onChange={(e) => setNilaiKontrak(e.target.value)}
                placeholder="6400000000"
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-mono-num font-bold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40"
              />
              {numericKontrak > 0 && (
                <p className="text-[10px] text-sky-300 font-semibold">{formatMiliar(numericKontrak)}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">
                Estimasi Biaya Operasional (Rp) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={estimasiBiaya}
                onChange={(e) => setEstimasiBiaya(e.target.value)}
                placeholder="4200000000"
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-mono-num font-bold text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40"
              />
              {numericEstimasi > 0 && (
                <p className="text-[10px] text-amber-300 font-semibold">
                  {formatMiliar(numericEstimasi)}
                  {rasioBiaya !== null ? ` (${rasioBiaya}% dari nilai kontrak)` : ''}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#94A3B8]">Target Selesai</label>
              <input
                type="date"
                value={targetSelesai}
                onChange={(e) => setTargetSelesai(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 neu-surface-sm rounded-xl text-xs font-semibold text-[#F8FAFC] outline-none border border-slate-600/40"
              />
            </div>
          </div>

          {/* Daftar Sub-Pekerjaan Kompleks */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                  Daftar Sub-Pekerjaan Kompleks ({subRows.length})
                </p>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                    Math.abs(totalBobotDraft - 100) < 0.01
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  }`}
                >
                  Total Bobot: {totalBobotDraft}%
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddSubRow}
                className="btn-neu px-3 py-1.5 !rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Item Pekerjaan</span>
              </button>
            </div>

            <div className="space-y-2">
              {subRows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-900/50 border border-slate-700/45"
                >
                  <input
                    value={row.nama_sub}
                    onChange={(e) => handleUpdateSubRow(idx, { nama_sub: e.target.value })}
                    required
                    placeholder="Nama rincian sub-pekerjaan *"
                    className="sm:col-span-5 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  />
                  <div className="sm:col-span-2 flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={row.bobot_persen}
                      onChange={(e) => handleUpdateSubRow(idx, { bobot_persen: e.target.value })}
                      placeholder="Bobot"
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-600/40 text-xs font-mono-num text-[#F8FAFC] outline-none"
                    />
                    <span className="text-[11px] font-bold text-[#94A3B8]">%</span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={row.anggaran_alokasi}
                    onChange={(e) => handleUpdateSubRow(idx, { anggaran_alokasi: e.target.value })}
                    placeholder="Alokasi Rp (opsional)"
                    className="sm:col-span-2 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-600/40 text-xs font-mono-num text-[#F8FAFC] outline-none"
                  />
                  <input
                    value={row.penanggung_jawab}
                    onChange={(e) => handleUpdateSubRow(idx, { penanggung_jawab: e.target.value })}
                    placeholder="PJ Awal"
                    className="sm:col-span-2 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  />
                  <button
                    type="button"
                    disabled={subRows.length <= 1}
                    onClick={() => handleRemoveSubRow(idx)}
                    aria-label="Hapus sub-pekerjaan"
                    className="sm:col-span-1 min-h-[38px] btn-neu !rounded-lg flex items-center justify-center text-rose-400 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#94A3B8]">
              Catatan Teknis Direktur Teknik (Opsional)
            </label>
            <textarea
              rows={2}
              value={catatanDirtek}
              onChange={(e) => setCatatanDirtek(e.target.value)}
              placeholder="Ringkasan lingkup pekerjaan, kebutuhan crane/armada, atau catatan termin..."
              className="w-full px-3 py-2 neu-surface-sm rounded-xl text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none border border-slate-600/40 resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-neu min-h-[40px] px-4 py-2 !rounded-xl text-xs font-bold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="btn-silver-neu-3d min-h-[40px] px-5 py-2 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{busyId === 'create' ? 'Mengajukan...' : 'Ajukan Proyek ke Dir. Keuangan'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['semua', 'dirkeu', 'dirut', 'revisi', 'lapangan'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => selectStage(tab)}
              className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                stageTab === tab
                  ? 'btn-silver-neu-3d !py-1'
                  : 'border-slate-700/60 text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab === 'semua'
                ? `Semua (${proyekList.length})`
                : tab === 'dirkeu'
                  ? `Menunggu Dirkeu (${counts.menungguDirkeu})`
                  : tab === 'dirut'
                    ? `Menunggu Dirut (${counts.menungguDirut})`
                    : tab === 'revisi'
                      ? `Perlu Revisi (${counts.perluRevisi})`
                      : `Lapangan (${counts.lapangan})`}
            </button>
          ))}
        </div>
        <span>Menampilkan {visibleProyek.length} proyek</span>
      </div>

      {/* Project Pipeline Cards */}
      {visibleProyek.length === 0 ? (
        <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[#94A3B8]">
          Tidak ada proyek pada tahap ini saat ini.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleProyek.map((proyek) => {
            const pct = calcProjectProgress(proyek);
            const finApproved = isFinanceApproved(proyek);
            const latestRep = latestReportByProyek.get(proyek.id);
            const estBiaya = Number(proyek.estimasi_biaya_operasional || 0);
            const ratioPct =
              proyek.nilai_kontrak > 0 && estBiaya > 0
                ? Math.round((estBiaya / proyek.nilai_kontrak) * 1000) / 10
                : null;
            const isDistOpen = expandedDistId === proyek.id;

            return (
              <div
                key={proyek.id}
                className="neu-surface rounded-2xl p-4 border border-slate-600/35 space-y-3"
              >
                {/* Top Row: Meta & Value */}
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-extrabold font-mono-num text-sky-400">
                        {proyek.kode_proyek}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg border ${
                          PROYEK_STATUS_BADGE[proyek.status] || PROYEK_STATUS_BADGE.Berjalan
                        }`}
                      >
                        {proyek.status}
                      </span>
                      {proyek.sumber_klien && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border border-slate-500/40 bg-slate-800/70 text-[#F8FAFC]">
                          {proyek.sumber_klien}
                        </span>
                      )}
                      {finApproved && (
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg border bg-emerald-500/15 text-emerald-300 border-emerald-500/40 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Sudah Disetujui Dir. Keuangan
                        </span>
                      )}
                      {!finApproved && proyek.status === 'Menunggu Dirkeu' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border bg-amber-500/10 text-amber-300 border-amber-500/30 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          Belum Divalidasi Keuangan
                        </span>
                      )}
                      {proyek.dana_estimasi_dicairkan && (
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg border bg-amber-500/15 text-amber-300 border-amber-500/40 inline-flex items-center gap-1">
                          <Wallet className="w-3 h-3" />
                          Modal Kerja Cair
                        </span>
                      )}
                      {proyek.dana_kontrak_masuk && (
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg border bg-emerald-500/20 text-emerald-300 border-emerald-400/50 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Kontrak 100% Masuk Kas
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                      {proyek.nama_proyek}
                    </h3>

                    <p className="text-[11px] text-[#94A3B8] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" />
                        {proyek.klien}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {proyek.lokasi}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5" />
                        {proyek.skema_pembayaran || DEFAULT_SKEMA_PEMBAYARAN}
                      </span>
                      {proyek.mandor_ditugaskan && (
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <HardHat className="w-3.5 h-3.5" />
                          Mandor: {proyek.mandor_ditugaskan}
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Financial Numbers */}
                  <div className="grid grid-cols-1 sm:flex sm:items-center gap-3 shrink-0">
                    <div className="neu-inset px-3.5 py-2.5 rounded-xl text-left sm:text-right">
                      <p className="text-[10px] font-bold uppercase text-[#94A3B8]">Nilai Kontrak</p>
                      <p className="text-base sm:text-lg font-bold dark-metallic-number font-mono-num tracking-tight">
                        {formatMiliar(proyek.nilai_kontrak)}
                      </p>
                    </div>
                    <div className="neu-inset px-3.5 py-2.5 rounded-xl text-left sm:text-right">
                      <p className="text-[10px] font-bold uppercase text-[#94A3B8]">Estimasi Biaya</p>
                      <p className="text-base sm:text-lg font-bold font-mono-num text-amber-300 tracking-tight">
                        {estBiaya > 0 ? formatMiliar(estBiaya) : '-'}
                      </p>
                      {ratioPct !== null && (
                        <p className="text-[10px] text-[#94A3B8] font-mono-num">{ratioPct}%</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Approval Audit Strip */}
                {(proyek.catatan_dirtek || proyek.catatan_dirkeu || proyek.catatan_dirut) && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                    {proyek.catatan_dirtek && (
                      <div className="neu-inset px-3 py-2 rounded-xl">
                        <span className="font-bold text-[#94A3B8] block">Catatan Dir. Teknik</span>
                        <span className="text-[#F8FAFC]">{proyek.catatan_dirtek}</span>
                      </div>
                    )}
                    {proyek.catatan_dirkeu && (
                      <div className="neu-inset px-3 py-2 rounded-xl">
                        <span className="font-bold text-amber-300 block">
                          Catatan Dir. Keuangan
                          {proyek.approved_dirkeu_at ? ` · ${formatTanggal(proyek.approved_dirkeu_at)}` : ''}
                        </span>
                        <span className="text-[#F8FAFC]">{proyek.catatan_dirkeu}</span>
                      </div>
                    )}
                    {proyek.catatan_dirut && (
                      <div className="neu-inset px-3 py-2 rounded-xl">
                        <span className="font-bold text-sky-300 block">
                          Catatan Dir. Utama
                          {proyek.approved_dirut_at ? ` · ${formatTanggal(proyek.approved_dirut_at)}` : ''}
                        </span>
                        <span className="text-[#F8FAFC]">{proyek.catatan_dirut}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-pekerjaan mini pills + Weighted Progress Bar */}
                <div className="neu-inset p-3 rounded-xl space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-[#94A3B8]">
                      Progres Fisik Tertimbang ({proyek.sub_pekerjaan.length} Sub-Pekerjaan)
                    </span>
                    <span className="text-emerald-300 font-mono-num">{pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {proyek.sub_pekerjaan.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pt-1">
                      {proyek.sub_pekerjaan.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 text-[10px] px-2.5 py-1.5 rounded-lg bg-slate-900/55 border border-slate-700/40"
                        >
                          <span className="text-[#F8FAFC] truncate" title={sub.nama_sub}>
                            {sub.nama_sub}
                          </span>
                          <span className="font-mono-num font-bold text-[#94A3B8] shrink-0">
                            {sub.bobot_persen}% ·{' '}
                            <strong className="text-emerald-300">{sub.progres_persen}%</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Latest Laden Progress Snapshot */}
                {latestRep && isFieldActiveProject(proyek) && (
                  <div className="neu-inset px-3 py-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
                    {latestRep.foto_url && (
                      <img
                        src={latestRep.foto_url}
                        alt="Bukti Progres Laden"
                        className="w-16 h-12 object-cover rounded-lg border border-slate-600/40 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Update Laden Terbaru ({latestRep.progres_persen}%) · {latestRep.nama_sub}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#F8FAFC] truncate">{latestRep.catatan}</p>
                      <p className="text-[10px] text-[#94A3B8]">
                        {latestRep.pelapor_nama} · {formatTanggal(latestRep.tanggal)} {latestRep.waktu}
                      </p>
                    </div>
                  </div>
                )}

                {/* ACTION AREA: TAHAP 2A — DIREKTUR KEUANGAN */}
                {proyek.status === 'Menunggu Dirkeu' && canFinanceApprove && (
                  <div className="pt-2 border-t border-slate-700/50 space-y-2.5">
                    <p className="text-[11px] font-extrabold text-amber-300">
                      Validasi Direktur Keuangan · Estimasi Biaya {formatRupiah(estBiaya)} ({proyek.skema_pembayaran || DEFAULT_SKEMA_PEMBAYARAN})
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={noteById[proyek.id] || ''}
                        onChange={(e) =>
                          setNoteById((prev) => ({ ...prev, [proyek.id]: e.target.value }))
                        }
                        placeholder="Catatan validasi biaya / alasan revisi..."
                        className="flex-1 min-h-[40px] px-3 py-2 neu-inset rounded-xl text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyId === `keu-${proyek.id}`}
                        onClick={() => handleDirkeuAction(proyek.id, 'approve')}
                        className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Setujui Estimasi Biaya (Lanjut ke Dirut)</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `keu-${proyek.id}`}
                        onClick={() => handleDirkeuAction(proyek.id, 'revisi')}
                        className="btn-neu min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold text-amber-300 cursor-pointer shrink-0"
                      >
                        Minta Revisi
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `keu-${proyek.id}`}
                        onClick={() => handleDirkeuAction(proyek.id, 'tolak')}
                        className="btn-neu min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold text-rose-400 cursor-pointer shrink-0"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                )}

                {/* ACTION AREA: TAHAP 2B — DIREKTUR UTAMA */}
                {proyek.status === 'Menunggu Dirut' && canDirutApprove && (
                  <div className="pt-2 border-t border-slate-700/50 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-extrabold text-sky-300">
                        Persetujuan Final Direktur Utama
                      </span>
                      {finApproved ? (
                        <span className="text-emerald-300 font-semibold">
                          Tervalidasi oleh {proyek.approved_dirkeu_by || 'Direktur Keuangan'}
                        </span>
                      ) : (
                        <span className="text-rose-400 font-semibold inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Terkunci: wajib disetujui Dir. Keuangan lebih dulu
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={noteById[proyek.id] || ''}
                        onChange={(e) =>
                          setNoteById((prev) => ({ ...prev, [proyek.id]: e.target.value }))
                        }
                        placeholder="Arahan / catatan final untuk Kepala Mandor..."
                        className="flex-1 min-h-[40px] px-3 py-2 neu-inset rounded-xl text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none"
                      />
                      <button
                        type="button"
                        disabled={!finApproved || busyId === `ut-${proyek.id}`}
                        onClick={() => handleDirutAction(proyek, 'approve')}
                        className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>Approve Final &amp; Serahkan ke Kepala Mandor</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `ut-${proyek.id}`}
                        onClick={() => handleDirutAction(proyek, 'revisi')}
                        className="btn-neu min-h-[40px] px-3 py-2 !rounded-xl text-xs font-bold text-amber-300 cursor-pointer shrink-0"
                      >
                        Revisi
                      </button>
                    </div>
                  </div>
                )}

                {/* ACTION AREA: REVISI & RESUBMIT — DIREKTUR TEKNIK */}
                {proyek.status === 'Perlu Revisi' && canCreateProposal && (
                  <div className="pt-2 border-t border-orange-500/30 space-y-2">
                    <p className="text-[11px] font-extrabold text-orange-300 flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5" />
                      Perlu Revisi &amp; Pengajuan Ulang ke Direktur Keuangan
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="number"
                        min={1}
                        value={resubmitEstById[proyek.id] ?? String(estBiaya || '')}
                        onChange={(e) =>
                          setResubmitEstById((prev) => ({ ...prev, [proyek.id]: e.target.value }))
                        }
                        placeholder="Revisi Estimasi Biaya (Rp)"
                        className="sm:col-span-3 min-h-[40px] px-3 py-2 neu-inset rounded-xl text-xs font-mono-num text-[#F8FAFC] outline-none"
                      />
                      <input
                        value={resubmitNoteById[proyek.id] ?? ''}
                        onChange={(e) =>
                          setResubmitNoteById((prev) => ({ ...prev, [proyek.id]: e.target.value }))
                        }
                        placeholder="Catatan perbaikan estimasi biaya / lingkup..."
                        className="sm:col-span-6 min-h-[40px] px-3 py-2 neu-inset rounded-xl text-xs text-[#F8FAFC] outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyId === `resub-${proyek.id}`}
                        onClick={() => handleResubmit(proyek)}
                        className="sm:col-span-3 btn-silver-neu-3d min-h-[40px] px-3 py-2 !rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        Kirim Ulang ke Dirkeu
                      </button>
                    </div>
                  </div>
                )}

                {/* ACTION AREA: TAHAP 3 — DISTRIBUSI KEPALA MANDOR & MANDOR */}
                {isFieldActiveProject(proyek) && proyek.status !== 'Selesai' && canDistribute && (
                  <div className="pt-2 border-t border-slate-700/50 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 text-[#94A3B8]">
                        <Users className="w-3.5 h-3.5 text-emerald-300" />
                        <span>
                          Mandor:{' '}
                          <strong className="text-[#F8FAFC]">
                            {proyek.mandor_ditugaskan || 'Belum ditugaskan'}
                          </strong>
                        </span>
                        {proyek.karyawan_ditugaskan && proyek.karyawan_ditugaskan.length > 0 && (
                          <span>
                            · Kru ({proyek.karyawan_ditugaskan.length}):{' '}
                            <strong className="text-[#F8FAFC]">
                              {proyek.karyawan_ditugaskan.join(', ')}
                            </strong>
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openDistributionEditor(proyek)}
                        className="btn-neu px-3 py-1.5 !rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <HardHat className="w-3.5 h-3.5 text-emerald-300" />
                        <span>
                          {isDistOpen ? 'Tutup Penugasan' : 'Atur Mandor & Kru Lapangan'}
                        </span>
                      </button>
                    </div>

                    {isDistOpen && (
                      <div className="neu-inset p-3.5 rounded-xl space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-[#94A3B8]">
                              Pilih Mandor Aktif *
                            </label>
                            <select
                              value={mandorById[proyek.id] || ''}
                              onChange={(e) =>
                                setMandorById((prev) => ({ ...prev, [proyek.id]: e.target.value }))
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-950/75 border border-slate-600/45 text-xs font-semibold text-[#F8FAFC] outline-none"
                            >
                              <option value="">-- Pilih Mandor --</option>
                              {fieldWorkerCandidates.mandorList.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="md:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold uppercase text-[#94A3B8]">
                              Pilih Karyawan Lapangan yang Berangkat Bersama
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {fieldWorkerCandidates.crewList.map((name) => {
                                const active = (crewById[proyek.id] || []).includes(name);
                                return (
                                  <button
                                    key={name}
                                    type="button"
                                    onClick={() => toggleCrewMember(proyek.id, name)}
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                      active
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                                        : 'bg-slate-900/60 text-[#94A3B8] border-slate-700/60 hover:text-[#F8FAFC]'
                                    }`}
                                  >
                                    {active ? '✓ ' : ''}
                                    {name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedDistId(null)}
                            className="btn-neu px-3 py-1.5 !rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `dist-${proyek.id}`}
                            onClick={() => handleDistribute(proyek)}
                            className="btn-silver-neu-3d px-4 py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60"
                          >
                            {busyId === `dist-${proyek.id}`
                              ? 'Menyimpan...'
                              : 'Simpan & Distribusikan ke Mandor'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ACTION AREA: TAHAP 4 — KONFIRMASI SELESAI 100% & PENCAIRAN TERMIN KONTRAK */}
                {isFieldActiveProject(proyek) &&
                  pct >= 100 &&
                  !proyek.dana_kontrak_masuk &&
                  canConfirmComplete && (
                    <div className="pt-2 border-t border-emerald-500/35 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="text-[11px] space-y-0.5">
                        <p className="font-extrabold text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Progres Fisik Mencapai 100% — Siap Cairkan Nilai Kontrak</span>
                        </p>
                        <p className="text-[#94A3B8]">
                          Klik konfirmasi untuk mencatat pemasukan otomatis sebesar{' '}
                          <strong className="text-[#F8FAFC] font-mono-num">
                            {formatRupiah(proyek.nilai_kontrak)}
                          </strong>{' '}
                          ke Saldo Rekening &amp; seluruh grafik keuangan.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `done-${proyek.id}`}
                        onClick={() => handleConfirmSelesai(proyek)}
                        className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                      >
                        <Wallet className="w-4 h-4" />
                        <span>
                          {busyId === `done-${proyek.id}`
                            ? 'Mencairkan Termin...'
                            : 'Konfirmasi Proyek Selesai 100% & Cairkan Termin'}
                        </span>
                      </button>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
