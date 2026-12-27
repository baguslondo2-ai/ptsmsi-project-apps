import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Coins,
  FolderOpen,
  Gauge,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AppDataset, Proyek, UserProfile } from '../types';
import { formatRupiah } from '../utils/format';
import {
  PROYEK_STATUS_BADGE,
  calcProjectProgress,
  formatMiliar,
  isFieldActiveProject,
  isFinanceApproved,
} from '../utils/projectWorkflow';
import { FeatureHeader } from './FeatureHeader';
import { ProyekLapanganSubViews } from './ProyekLapanganSubViews';

interface DirectorProyekCompactViewProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type StageFilter = 'semua' | 'dirkeu' | 'dirut' | 'revisi' | 'lapangan';
type ProyekSubTab = 'RINGKASAN' | 'PROGRES' | 'ALAT';

const DIRUT_NOTE_PRESETS = [
  'Disetujui penuh sesuai RAB — lanjutkan eksekusi lapangan',
  'Perlu revisi rincian sub-pekerjaan dan estimasi anggaran',
  'Sesuaikan jadwal dan penugasan tim sebelum mulai',
];

const FLOW_STEPS = [
  'Dir. Teknik Ajukan',
  'Validasi Dir. Keuangan',
  'Approval Final Dir. Utama',
  'Kepala Mandor & Lapangan',
];

function formatCompactMoney(val: number): string {
  if (!val || val <= 0) return 'Rp 0';
  return formatMiliar(val);
}

export const DirectorProyekCompactView: React.FC<DirectorProyekCompactViewProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);
  const [subTab, setSubTab] = useState<ProyekSubTab>('RINGKASAN');
  const [stageTab, setStageTab] = useState<StageFilter>('semua');
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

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

  const counts = useMemo(() => {
    return {
      semua: proyekList.length,
      dirkeu: proyekList.filter((p) => p.status === 'Menunggu Dirkeu').length,
      dirut: proyekList.filter((p) => p.status === 'Menunggu Dirut').length,
      revisi: proyekList.filter((p) => p.status === 'Perlu Revisi').length,
      lapangan: proyekList.filter((p) => isFieldActiveProject(p)).length,
    };
  }, [proyekList]);

  const filteredList = useMemo(() => {
    if (stageTab === 'dirkeu') return proyekList.filter((p) => p.status === 'Menunggu Dirkeu');
    if (stageTab === 'dirut') return proyekList.filter((p) => p.status === 'Menunggu Dirut');
    if (stageTab === 'revisi') return proyekList.filter((p) => p.status === 'Perlu Revisi');
    if (stageTab === 'lapangan') return proyekList.filter((p) => isFieldActiveProject(p));
    return proyekList;
  }, [proyekList, stageTab]);

  const handleDirutAction = async (proyek: Proyek, decision: 'approve' | 'revisi') => {
    if (decision === 'approve' && (!isFinanceApproved(proyek) || proyek.status !== 'Menunggu Dirut')) {
      onNotify(
        'Proyek belum disetujui Direktur Keuangan. Validasi biaya wajib selesai sebelum diserahkan ke Kepala Mandor.',
        'error'
      );
      return;
    }
    const note = (
      noteById[proyek.id] ||
      (decision === 'revisi' ? DIRUT_NOTE_PRESETS[1] : DIRUT_NOTE_PRESETS[0])
    ).trim();

    setBusyId(proyek.id);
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
          ? 'Approval final selesai! Proyek resmi diserahkan ke Kepala Mandor.'
          : 'Permintaan revisi telah dikirim kembali ke Direktur Teknik.'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filterButtons: Array<{ id: StageFilter; label: string; count: number }> = [
    { id: 'semua', label: 'Semua', count: counts.semua },
    { id: 'dirkeu', label: 'Menunggu Dirkeu', count: counts.dirkeu },
    { id: 'dirut', label: 'Menunggu Dirut', count: counts.dirut },
    { id: 'revisi', label: 'Perlu Revisi', count: counts.revisi },
    { id: 'lapangan', label: 'Lapangan', count: counts.lapangan },
  ];

  return (
    <div className="space-y-4">
      <FeatureHeader
        title="Proyek & Sub-Pekerjaan"
        subtitle="Ringkasan kontrak, alur persetujuan berjenjang & pemantauan real-time Direktur Utama"
        icon={Briefcase}
        user={user}
      />

      {/* BARIS 1 — 4 KARTU RINGKASAN PROYEK & ANGGARAN (1 KOLOM MOBILE, 4 KOLOM DESKTOP) */}
      <section
        aria-label="Ringkasan Proyek dan Anggaran"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <div className="dark-metallic-card h-full p-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Total Nilai Proyek
            </span>
            <Building2 className="w-4 h-4 text-[#E2E8F0] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl lg:text-2xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
            {formatCompactMoney(summary.totalNilai)}
          </p>
          <p className="text-[11px] text-[#94A3B8]">
            {formatRupiah(summary.totalNilai)} · {proyekList.length} Proyek
          </p>
        </div>

        <div className="dark-metallic-card h-full p-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              % Progres Fisik
            </span>
            <Gauge className="w-4 h-4 text-[#22C55E] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl lg:text-2xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
            {summary.avgProgres}%
          </p>
          <div className="space-y-1">
            <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#CBD5E1] to-[#FFFFFF]"
                style={{ width: `${Math.min(100, Math.max(0, summary.avgProgres))}%` }}
              />
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              Rata-rata progres lapangan
            </p>
          </div>
        </div>

        <div className="dark-metallic-card h-full p-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Dana Terpakai
            </span>
            <Coins className="w-4 h-4 text-[#F59E0B] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl lg:text-2xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
            {formatCompactMoney(summary.totalDana)}
          </p>
          <p className="text-[11px] text-[#94A3B8]">
            {summary.totalNilai > 0
              ? `Serapan ${Math.round((summary.totalDana / summary.totalNilai) * 100)}% kontrak`
              : 'Realisasi kumulatif Rp 0'}
          </p>
        </div>

        <div className="dark-metallic-card h-full p-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              Sisa Anggaran
            </span>
            <Wallet className="w-4 h-4 text-[#CBD5E1] shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl lg:text-2xl xl:text-[26px] font-bold dark-metallic-number tracking-tight leading-tight">
            {formatCompactMoney(summary.sisa)}
          </p>
          <p className="text-[11px] text-[#94A3B8]">
            {summary.totalNilai > 0 ? 'Saldo kontrak tersisa' : 'Belum ada sisa kontrak'}
          </p>
        </div>
      </section>

      {/* 3 TOMBOL PILL SUB-TAMPILAN UTAMA: Ringkasan & Approval Proyek, Laporan Progres Lapangan, Alat Dibawa */}
      <section aria-label="Sub-Tampilan Proyek" className="dark-metallic-card p-3.5 sm:px-5 sm:py-4 space-y-3">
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

        {subTab === 'RINGKASAN' && (
          <>
            <div className="relative z-10 w-full h-px bg-gradient-to-r from-transparent via-slate-400/25 to-transparent" />

            {/* Garis alur ringkas 1 baris */}
            <div className="relative z-10 flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5 text-[11px]">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8] shrink-0 mr-1">
                Alur:
              </span>
              {FLOW_STEPS.map((step, idx) => (
                <React.Fragment key={step}>
                  <span className="font-bold text-[#E2E8F0] whitespace-nowrap shrink-0">
                    {step}
                  </span>
                  {idx < FLOW_STEPS.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Barisan tombol pill filter horizontal */}
            <div className="relative z-10 flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5">
              {filterButtons.map((btn) => {
                const isActive = stageTab === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setStageTab(btn.id)}
                    className={`min-h-[36px] px-3.5 py-1.5 !rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      isActive ? 'btn-silver-neu-3d' : 'btn-neu'
                    }`}
                  >
                    <span>{btn.label}</span>
                    <span
                      className={`font-mono-num text-[11px] ${
                        isActive ? 'text-[#090A0F]/80' : 'text-[#94A3B8]'
                      }`}
                    >
                      ({btn.count})
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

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

      {/* BARIS 3 — DAFTAR KARTU PROYEK / EMPTY STATE RAPI */}
      {subTab === 'RINGKASAN' && (filteredList.length === 0 ? (
        <section className="dark-metallic-card px-5 py-10 flex flex-col items-center justify-center text-center gap-2">
          <div className="w-11 h-11 rounded-2xl neu-inset flex items-center justify-center text-[#94A3B8]">
            <FolderOpen className="w-5 h-5" />
          </div>
          <p className="text-sm font-extrabold text-[#F8FAFC]">
            Belum ada proyek pada tahap ini
          </p>
          <p className="text-xs text-[#94A3B8] max-w-sm">
            Data proyek dan persetujuan akan tampil otomatis secara real-time saat Direktur Teknik mengajukan proyek baru ke database Supabase.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredList.map((proyek) => {
            const pct = calcProjectProgress(proyek);
            const badgeCls =
              PROYEK_STATUS_BADGE[proyek.status] ||
              'bg-slate-700/40 text-slate-200 border-slate-500/40';
            const isWaitingDirut = proyek.status === 'Menunggu Dirut';
            const isBusy = busyId === proyek.id;
            const estBiaya = Number(proyek.estimasi_biaya_operasional) || 0;
            const clientLabel = proyek.sumber_klien || (proyek.klien?.toLowerCase().includes('pln') ? 'PLN' : 'Swasta');
            const terminLabel = proyek.skema_pembayaran || 'Termin 3–4 Bulan';

            return (
              <article key={proyek.id} className="dark-metallic-card p-4 sm:p-5 space-y-4">
                {/* Header Kartu Proyek */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-400/15 pb-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-num text-[11px] font-extrabold text-[#CBD5E1] bg-slate-800/80 border border-slate-500/35 px-2 py-0.5 rounded-md">
                        {proyek.kode_proyek}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border border-slate-400/30 text-[#E2E8F0]">
                        {clientLabel}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border border-slate-500/30 text-[#94A3B8]">
                        {terminLabel}
                      </span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${badgeCls}`}>
                        {proyek.status}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] leading-snug">
                      {proyek.nama_proyek}
                    </h3>
                    <p className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {proyek.klien} · {proyek.lokasi}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Body Kartu Proyek (2 Kolom Ringkas) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Kiri: Nilai Kontrak, Estimasi Biaya, Progress Fisik & Daftar Sub-Pekerjaan */}
                  <div className={`${isWaitingDirut ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="neu-inset rounded-xl p-3">
                        <p className="text-[10px] font-bold uppercase text-[#94A3B8]">Nilai Kontrak</p>
                        <p className="text-base sm:text-lg font-bold dark-metallic-number tracking-tight mt-0.5">
                          {formatCompactMoney(proyek.nilai_kontrak)}
                        </p>
                      </div>
                      <div className="neu-inset rounded-xl p-3">
                        <p className="text-[10px] font-bold uppercase text-[#94A3B8]">Estimasi Biaya</p>
                        <p className="text-base sm:text-lg font-bold dark-metallic-number tracking-tight mt-0.5">
                          {formatCompactMoney(estBiaya)}
                        </p>
                      </div>
                      <div className="neu-inset rounded-xl p-3">
                        <p className="text-[10px] font-bold uppercase text-[#94A3B8]">Dana Terpakai</p>
                        <p className="text-base sm:text-lg font-bold dark-metallic-number tracking-tight mt-0.5">
                          {formatCompactMoney(proyek.dana_terpakai)}
                        </p>
                      </div>
                    </div>

                    {proyek.catatan_dirkeu && (
                      <div className="neu-inset rounded-xl p-3 text-xs border border-[#22C55E]/25">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#22C55E] flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Catatan Validasi Dir. Keuangan</span>
                        </p>
                        <p className="text-[#E2E8F0] mt-1">{proyek.catatan_dirkeu}</p>
                        {proyek.approved_dirkeu_by && (
                          <p className="text-[10px] text-[#94A3B8] mt-1">
                            Oleh: {proyek.approved_dirkeu_by}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Progress bar persentase fisik */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#94A3B8]">Progres Fisik Real-Time</span>
                        <span className="dark-metallic-number font-extrabold">{pct}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-800/90 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#CBD5E1] to-[#FFFFFF]"
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                    </div>

                    {/* Daftar Sub-Pekerjaan ringkas */}
                    {(proyek.sub_pekerjaan || []).length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                          Sub-Pekerjaan ({proyek.sub_pekerjaan.length})
                        </p>
                        <div className="divide-y divide-slate-400/15 neu-inset rounded-xl px-3">
                          {proyek.sub_pekerjaan.map((sub) => (
                            <div
                              key={sub.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-[#F8FAFC] truncate">{sub.nama_sub}</p>
                                <p className="text-[10px] text-[#94A3B8] truncate">
                                  Bobot {sub.bobot_persen}% · {sub.penanggung_jawab}
                                </p>
                              </div>
                              <span className="dark-metallic-number text-xs shrink-0">
                                {sub.progres_persen}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Kanan: Kotak Aksi Khusus Status Menunggu Dirut */}
                  {isWaitingDirut && (
                    <div className="lg:col-span-5 neu-inset rounded-2xl p-4 space-y-3 border border-slate-300/25">
                      <p className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#E2E8F0] shrink-0" />
                        <span>Persetujuan Final Direktur Utama</span>
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {DIRUT_NOTE_PRESETS.map((preset) => {
                          const isPicked = (noteById[proyek.id] || DIRUT_NOTE_PRESETS[0]) === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setNoteById((prev) => ({ ...prev, [proyek.id]: preset }))
                              }
                              className={`px-3 py-1.5 !rounded-xl text-[11px] font-bold text-left cursor-pointer ${
                                isPicked ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDirutAction(proyek, 'approve')}
                          className="btn-silver-neu-3d w-full min-h-[42px] px-4 py-2 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                          )}
                          <span>Approve Final &amp; Serahkan ke Kepala Mandor</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (!noteById[proyek.id]) {
                              setNoteById((prev) => ({
                                ...prev,
                                [proyek.id]: DIRUT_NOTE_PRESETS[1],
                              }));
                            }
                            handleDirutAction(proyek, 'revisi');
                          }}
                          className="btn-neu w-full min-h-[38px] px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer text-[#F59E0B] disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Minta Revisi</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ))}
    </div>
  );
};
