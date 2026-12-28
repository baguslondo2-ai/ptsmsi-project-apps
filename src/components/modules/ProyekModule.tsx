import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  MapPin,
  Plus,
  Save,
  TrendingUp,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isFullAccessRole,
  type AppDataset,
  type Proyek,
  type ProyekStatus,
  type SubPekerjaan,
  type UserProfile,
} from '../../types';
import { formatRupiah, formatTanggal } from '../../utils/format';
import {
  PROYEK_STATUS_BADGE,
  calcProjectProgress,
  formatMiliar,
  isFinanceApproved,
} from '../../utils/projectWorkflow';
import { DirectorProyekCompactView } from '../DirectorProyekCompactView';
import { FeatureHeader } from '../FeatureHeader';
import { ProjectApprovalWorkflowPanel } from '../ProjectApprovalWorkflowPanel';
import { ProyekLapanganSubViews } from '../ProyekLapanganSubViews';

interface ProyekModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const STATUS_BADGE = PROYEK_STATUS_BADGE;

export const ProyekModule: React.FC<ProyekModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);
  const [subTab, setSubTab] = useState<'RINGKASAN' | 'PROGRES' | 'ALAT'>(
    user.role === 'laden' || user.peran_hari_ini === 'laden' ? 'PROGRES' : 'RINGKASAN'
  );
  const [expandedId, setExpandedId] = useState<string | null>(proyekList[0]?.id || null);
  const [showAddProyek, setShowAddProyek] = useState(false);
  const [addSubForProyekId, setAddSubForProyekId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit inline sub-pekerjaan state
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editProgres, setEditProgres] = useState(0);
  const [editDana, setEditDana] = useState('');
  const [editCatatan, setEditCatatan] = useState('');

  // Form tambah proyek
  const [kode, setKode] = useState('');
  const [namaProyek, setNamaProyek] = useState('');
  const [klien, setKlien] = useState('PT PLN (Persero)');
  const [lokasi, setLokasi] = useState('');
  const [nilaiKontrak, setNilaiKontrak] = useState('');
  const [tglMulai, setTglMulai] = useState(() => new Date().toISOString().slice(0, 10));
  const [targetSelesai, setTargetSelesai] = useState('');
  const [statusProyek, setStatusProyek] = useState<ProyekStatus>('Menunggu Dirkeu');

  // Form tambah sub-pekerjaan
  const [namaSub, setNamaSub] = useState('');
  const [bobot, setBobot] = useState('25');
  const [anggaranAlokasi, setAnggaranAlokasi] = useState('');
  const [pj, setPj] = useState('Kepala Mandor');

  const canCreateProject = isFullAccessRole(user.role) || user.role === 'direktur_teknik';
  const canUpdateSub =
    isFullAccessRole(user.role) ||
    user.role === 'direktur_teknik' ||
    user.role === 'direktur_keuangan' ||
    user.role === 'kepala_mandor' ||
    user.role === 'mandor';

  const summary = useMemo(() => {
    const totalNilai = proyekList.reduce((acc, p) => acc + (Number(p.nilai_kontrak) || 0), 0);
    const totalDana = proyekList.reduce((acc, p) => acc + (Number(p.dana_terpakai) || 0), 0);
    const sisa = Math.max(0, totalNilai - totalDana);
    const avgProgres =
      proyekList.length > 0
        ? Math.round(
            proyekList.reduce((acc, p) => acc + calcProjectProgress(p), 0) / proyekList.length
          )
        : 0;
    return { totalNilai, totalDana, sisa, avgProgres };
  }, [proyekList]);

  const handleCreateProyek = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericNilai = Number(nilaiKontrak);
    if (!namaProyek.trim() || !lokasi.trim() || !Number.isFinite(numericNilai) || numericNilai <= 0) {
      onNotify('Nama proyek, lokasi, dan nilai kontrak wajib diisi dengan benar.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch<Proyek>('/api/proyek', {
        method: 'POST',
        token,
        body: {
          kode_proyek: kode.trim() || undefined,
          nama_proyek: namaProyek.trim(),
          klien: klien.trim() || 'PT PLN (Persero)',
          lokasi: lokasi.trim(),
          nilai_kontrak: numericNilai,
          tanggal_mulai: tglMulai,
          target_selesai: targetSelesai || tglMulai,
          status: statusProyek,
        },
      });
      setKode('');
      setNamaProyek('');
      setLokasi('');
      setNilaiKontrak('');
      setTargetSelesai('');
      setShowAddProyek(false);
      await onRefresh();
      onNotify('Proyek baru berhasil ditambahkan.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addSubForProyekId) return;
    if (!namaSub.trim()) {
      onNotify('Nama sub-pekerjaan wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch<SubPekerjaan>(`/api/proyek/${addSubForProyekId}/sub`, {
        method: 'POST',
        token,
        body: {
          nama_sub: namaSub.trim(),
          bobot_persen: Number(bobot) || 0,
          anggaran_alokasi: Number(anggaranAlokasi) || 0,
          penanggung_jawab: pj.trim() || 'Tim Lapangan',
        },
      });
      setNamaSub('');
      setBobot('25');
      setAnggaranAlokasi('');
      setAddSubForProyekId(null);
      await onRefresh();
      onNotify('Sub-pekerjaan berhasil ditambahkan ke proyek.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const startEditSub = (sub: SubPekerjaan) => {
    setEditingSubId(sub.id);
    setEditProgres(sub.progres_persen);
    setEditDana(String(sub.dana_terpakai));
    setEditCatatan(sub.catatan_terakhir || '');
  };

  const handleSaveSub = async (proyekId: string, subId: string) => {
    setSaving(true);
    try {
      await apiFetch(`/api/proyek/${proyekId}/sub/${subId}`, {
        method: 'PATCH',
        token,
        body: {
          progres_persen: Math.min(100, Math.max(0, Number(editProgres) || 0)),
          dana_terpakai: Math.max(0, Number(editDana) || 0),
          catatan_terakhir: editCatatan.trim(),
        },
      });
      setEditingSubId(null);
      await onRefresh();
      onNotify('Progres dan realisasi dana sub-pekerjaan berhasil diperbarui.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (user.role === 'direktur_utama') {
    return (
      <DirectorProyekCompactView
        token={token}
        user={user}
        data={data}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-6">
      <FeatureHeader
        title="Proyek & Sub-Pekerjaan"
        subtitle="Pantau kontrak skala Rp Miliar, progres fisik 0–100%, dana terpakai & sisa anggaran real-time"
        icon={Briefcase}
        user={user}
      />

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-5 space-y-2 h-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                Total Nilai Proyek
              </span>
              <Building2 className="w-4 h-4 text-slate-300 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {formatMiliar(summary.totalNilai)}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {formatRupiah(summary.totalNilai)} · {proyekList.length} Proyek
            </p>
          </div>
        </div>

        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-5 space-y-2 h-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                % Progres Fisik
              </span>
              <TrendingUp className="w-4 h-4 text-slate-300 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {summary.avgProgres}%
            </p>
            <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${summary.avgProgres}%` }}
              />
            </div>
          </div>
        </div>

        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-5 space-y-2 h-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                Dana Terpakai
              </span>
              <Wallet className="w-4 h-4 text-slate-300 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {formatMiliar(summary.totalDana)}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {formatRupiah(summary.totalDana)}
            </p>
          </div>
        </div>

        <div className="silver-frame-3d">
          <div className="dark-metallic-card neu-surface p-5 space-y-2 h-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                Sisa Anggaran
              </span>
              <CheckCircle2 className="w-4 h-4 text-slate-300 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
              {formatMiliar(summary.sisa)}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {formatRupiah(summary.sisa)}
            </p>
          </div>
        </div>
      </div>

      {/* 3 Sub-Tab Terpadu Proyek & Pekerjaan Lapangan */}
      <div className="dark-metallic-card p-3.5 sm:px-5 sm:py-4">
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('RINGKASAN')}
            className={`min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'RINGKASAN' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5 shrink-0" />
            <span>Ringkasan &amp; Approval Proyek ({proyekList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('PROGRES')}
            className={`min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'PROGRES' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span>Laporan Progres Lapangan (Real-Time) ({(data.laporan_laden || []).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ALAT')}
            className={`min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'ALAT' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>Alat Dibawa ke Lapangan ({(data.alat_dibawa || []).length})</span>
          </button>
        </div>
      </div>

      {subTab === 'PROGRES' && (
        <ProyekLapanganSubViews
          mode="PROGRES"
          token={token}
          user={user}
          data={data}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === 'ALAT' && (
        <ProyekLapanganSubViews
          mode="ALAT"
          token={token}
          user={user}
          data={data}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === 'RINGKASAN' && (
      <>
      {/* Multi-Level Approval Pipeline & Form Terima Proyek Baru */}
      <ProjectApprovalWorkflowPanel
        data={data}
        user={user}
        token={token}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#F8FAFC]">
            Daftar Kontrak & Sub-Pekerjaan Aktif
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Laporan progres dari Laden & Mandor otomatis terhubung ke sub-pekerjaan proyek.
          </p>
        </div>
        {canCreateProject && (
          <button
            type="button"
            onClick={() => setShowAddProyek((prev) => !prev)}
            className="btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer"
          >
            {showAddProyek ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddProyek ? 'Tutup Form' : 'Buat Proyek Baru'}</span>
          </button>
        )}
      </div>

      {/* Form Buat Proyek Baru */}
      {showAddProyek && canCreateProject && (
        <div className="silver-frame-3d">
          <form onSubmit={handleCreateProyek} className="dark-metallic-card neu-surface p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">
              Formulir Proyek Baru (Skala Rp Miliar)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Kode Proyek (Opsional)</label>
                <input
                  value={kode}
                  onChange={(e) => setKode(e.target.value)}
                  placeholder="PRJ-2026-03"
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-[11px] font-bold text-[#94A3B8]">Nama Proyek *</label>
                <input
                  value={namaProyek}
                  onChange={(e) => setNamaProyek(e.target.value)}
                  placeholder="Contoh: Pembangunan Jaringan SUTM 20 kV Koridor Barat"
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Klien / Pemberi Kerja</label>
                <input
                  value={klien}
                  onChange={(e) => setKlien(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Lokasi *</label>
                <input
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  placeholder="Kota / Kabupaten"
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Nilai Kontrak (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  value={nilaiKontrak}
                  onChange={(e) => setNilaiKontrak(e.target.value)}
                  placeholder="12500000000"
                  required
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Tanggal Mulai</label>
                <input
                  type="date"
                  value={tglMulai}
                  onChange={(e) => setTglMulai(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Target Selesai</label>
                <input
                  type="date"
                  value={targetSelesai}
                  onChange={(e) => setTargetSelesai(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Status</label>
                <select
                  value={statusProyek}
                  onChange={(e) => setStatusProyek(e.target.value as ProyekStatus)}
                  className="w-full min-h-[42px] px-3 py-2 neu-inset text-sm text-[#F8FAFC] outline-none bg-transparent"
                >
                  <option value="Perencanaan" className="bg-slate-900">Perencanaan</option>
                  <option value="Berjalan" className="bg-slate-900">Berjalan</option>
                  <option value="Tertunda" className="bg-slate-900">Tertunda</option>
                  <option value="Selesai" className="bg-slate-900">Selesai</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddProyek(false)}
                className="btn-neu px-4 py-2 !rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-silver-neu-3d px-5 py-2 !rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Proyek'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Project Cards */}
      <div className="space-y-4">
        {proyekList.length === 0 ? (
          <div className="silver-frame-3d">
            <div className="dark-metallic-card neu-surface p-8 text-center text-sm text-[#94A3B8]">
              Belum ada data proyek. Direktur Utama atau Admin Kantor dapat menambahkan proyek baru.
            </div>
          </div>
        ) : (
          proyekList.map((proyek) => {
            const pct = calcProjectProgress(proyek);
            const sisa = Math.max(0, proyek.nilai_kontrak - proyek.dana_terpakai);
            const isExpanded = expandedId === proyek.id;

            return (
              <div key={proyek.id} className="silver-frame-3d">
                <div className="dark-metallic-card neu-surface p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold text-sky-400 tracking-wide">
                          {proyek.kode_proyek}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-lg border ${
                            STATUS_BADGE[proyek.status] || STATUS_BADGE.Berjalan
                          }`}
                        >
                          {proyek.status}
                        </span>
                        {isFinanceApproved(proyek) && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border bg-emerald-500/15 text-emerald-300 border-emerald-500/35">
                            Sudah Disetujui Dir. Keuangan
                          </span>
                        )}
                        {proyek.mandor_ditugaskan && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border border-slate-500/40 bg-slate-800/70 text-[#F8FAFC]">
                            Mandor: {proyek.mandor_ditugaskan}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                        {proyek.nama_proyek}
                      </h3>
                      <p className="text-xs text-[#94A3B8] flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>{proyek.klien}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {proyek.lokasi}
                        </span>
                        <span>
                          {formatTanggal(proyek.tanggal_mulai)} – {formatTanggal(proyek.target_selesai)}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-[11px] text-[#94A3B8] font-semibold">Nilai Kontrak</p>
                        <p className="text-lg font-extrabold dark-metallic-number">
                          {formatMiliar(proyek.nilai_kontrak)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : proyek.id)}
                        className="btn-neu min-h-[40px] px-3 py-2 !rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                      >
                        <span>{isExpanded ? 'Tutup' : 'Detail Sub'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Progress & Budget Bar */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 neu-inset p-3.5">
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                        <span className="text-[#94A3B8]">Progres Fisik</span>
                        <span className="text-emerald-400">{pct}%</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-800/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between md:flex-col md:items-start md:justify-center">
                      <span className="text-[11px] text-[#94A3B8] font-semibold">Dana Terpakai</span>
                      <span className="text-sm font-extrabold text-amber-400">
                        {formatRupiah(proyek.dana_terpakai)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between md:flex-col md:items-start md:justify-center">
                      <span className="text-[11px] text-[#94A3B8] font-semibold">Sisa Anggaran</span>
                      <span className="text-sm font-extrabold text-sky-400">
                        {formatRupiah(sisa)}
                      </span>
                    </div>
                  </div>

                  {/* Sub-Pekerjaan */}
                  {isExpanded && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                          Rincian Sub-Pekerjaan ({proyek.sub_pekerjaan.length})
                        </h4>
                        {canCreateProject && (
                          <button
                            type="button"
                            onClick={() =>
                              setAddSubForProyekId(addSubForProyekId === proyek.id ? null : proyek.id)
                            }
                            className="btn-neu px-3 py-1.5 !rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tambah Sub-Pekerjaan</span>
                          </button>
                        )}
                      </div>

                      {addSubForProyekId === proyek.id && (
                        <form onSubmit={handleCreateSub} className="neu-inset p-4 space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <input
                              value={namaSub}
                              onChange={(e) => setNamaSub(e.target.value)}
                              placeholder="Nama sub-pekerjaan *"
                              required
                              className="md:col-span-2 min-h-[38px] px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                            />
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={bobot}
                              onChange={(e) => setBobot(e.target.value)}
                              placeholder="Bobot %"
                              className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                            />
                            <input
                              type="number"
                              min={0}
                              value={anggaranAlokasi}
                              onChange={(e) => setAnggaranAlokasi(e.target.value)}
                              placeholder="Alokasi Dana (Rp)"
                              className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <input
                              value={pj}
                              onChange={(e) => setPj(e.target.value)}
                              placeholder="Penanggung jawab"
                              className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none flex-1 max-w-xs"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setAddSubForProyekId(null)}
                                className="btn-neu px-3 py-1.5 !rounded-xl text-xs font-bold cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={saving}
                                className="btn-silver-neu-3d px-4 py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer"
                              >
                                Simpan Sub
                              </button>
                            </div>
                          </div>
                        </form>
                      )}

                      <div className="space-y-2.5">
                        {proyek.sub_pekerjaan.map((sub) => {
                          const isEditing = editingSubId === sub.id;
                          return (
                            <div
                              key={sub.id}
                              className="neu-inset p-3.5 rounded-2xl flex flex-col gap-2.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-[#F8FAFC]">{sub.nama_sub}</p>
                                  <p className="text-[11px] text-[#94A3B8]">
                                    Bobot {sub.bobot_persen}% · PJ: {sub.penanggung_jawab} · Alokasi:{' '}
                                    {formatRupiah(sub.anggaran_alokasi)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <span className="text-sm font-extrabold text-emerald-400">
                                    {sub.progres_persen}%
                                  </span>
                                  {canUpdateSub && !isEditing && (
                                    <button
                                      type="button"
                                      onClick={() => startEditSub(sub)}
                                      className="btn-neu px-2.5 py-1.5 !rounded-lg text-[11px] font-bold cursor-pointer"
                                    >
                                      Update
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-500"
                                  style={{ width: `${sub.progres_persen}%` }}
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                                <span>
                                  Dana terpakai:{' '}
                                  <strong className="text-amber-400">
                                    {formatRupiah(sub.dana_terpakai)}
                                  </strong>
                                </span>
                                {sub.catatan_terakhir && (
                                  <span className="truncate max-w-md">
                                    Catatan: {sub.catatan_terakhir}
                                  </span>
                                )}
                              </div>

                              {isEditing && (
                                <div className="pt-2 border-t border-slate-700/50 space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                      <label className="text-[10px] font-bold text-[#94A3B8]">
                                        Progres ({editProgres}%)
                                      </label>
                                      <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={editProgres}
                                        onChange={(e) => setEditProgres(Number(e.target.value))}
                                        className="w-full mt-1 accent-emerald-400"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-bold text-[#94A3B8]">
                                        Dana Terpakai (Rp)
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        value={editDana}
                                        onChange={(e) => setEditDana(e.target.value)}
                                        className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-bold text-[#94A3B8]">
                                        Catatan Lapangan
                                      </label>
                                      <input
                                        value={editCatatan}
                                        onChange={(e) => setEditCatatan(e.target.value)}
                                        className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingSubId(null)}
                                      className="btn-neu px-3 py-1.5 !rounded-lg text-[11px] font-bold cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleSaveSub(proyek.id, sub.id)}
                                      className="btn-silver-neu-3d px-3.5 py-1.5 !rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      <span>Simpan</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      </>
      )}
    </div>
  );
};
