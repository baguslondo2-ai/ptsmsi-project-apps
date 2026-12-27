import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  Plus,
  Send,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  ROLE_LABELS,
  isFullAccessRole,
  type AlatDibawaKondisi,
  type AppDataset,
  type UserProfile,
} from '../types';
import { formatTanggal } from '../utils/format';
import { calcProjectProgress, isFieldActiveProject } from '../utils/projectWorkflow';
import { AlatDibawaPanel } from './AlatDibawaPanel';
import { ReceiptUpload } from './ReceiptUpload';

const PROGRES_PRESETS = [0, 25, 50, 75, 100] as const;

const CATATAN_PRESETS = [
  'Survey jalur & persiapan material di lokasi proyek selesai',
  'Pemasangan tiang, pondasi & konstruksi utama sedang berjalan',
  'Penarikan kabel SUTM/SUTR & aksesoris jaringan terpasang rapi',
  'Pengujian teknis, komisioning & inspeksi keselamatan K3 selesai',
  'Pekerjaan fisik mencapai target 100% siap serah terima',
];

const ALAT_PROYEK_PRESETS = [
  'Hydraulic Crimper 240mm²',
  'Chain Hoist & Takel 2 Ton',
  'Tangga Fiberglass 9 Meter',
  'Tali Tambang & Harness K3',
  'Megger Insulation Tester',
  'Bor Listrik & Kunci Torsi',
];

interface ProyekLapanganSubViewsProps {
  mode: 'PROGRES' | 'ALAT';
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ProyekLapanganSubViews: React.FC<ProyekLapanganSubViewsProps> = ({
  mode,
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const allProyek = useMemo(() => data.proyek || [], [data.proyek]);
  const proyekList = useMemo(() => {
    const active = allProyek.filter((p) => isFieldActiveProject(p) && p.status !== 'Selesai');
    return active.length > 0 ? active : allProyek;
  }, [allProyek]);
  const reports = useMemo(() => data.laporan_laden || [], [data.laporan_laden]);

  // Role Laden, Admin Aplikasi, Kepala Mandor, dan Mandor dapat mengirim laporan progres cepat
  const canInputProgres =
    user.role === 'laden' ||
    isFullAccessRole(user.role) ||
    user.role === 'mandor' ||
    user.role === 'kepala_mandor' ||
    user.peran_hari_ini === 'laden' ||
    user.peran_hari_ini === 'mandor';

  const canInputAlat = canInputProgres;

  // State Input Progres 1-Klik (tanpa pengetikan panjang)
  const [selectedProyekId, setSelectedProyekId] = useState(proyekList[0]?.id || '');
  const selectedProyek = useMemo(
    () => proyekList.find((p) => p.id === selectedProyekId) || proyekList[0],
    [proyekList, selectedProyekId]
  );
  const subs = selectedProyek?.sub_pekerjaan || [];
  const [selectedSubId, setSelectedSubId] = useState(subs[0]?.id || '');
  const activeSub = subs.find((s) => s.id === selectedSubId) || subs[0];

  const [progres, setProgres] = useState<number>(activeSub?.progres_persen ?? 50);
  const [catatanPresetIdx, setCatatanPresetIdx] = useState<number>(1);
  const [fotoUrl, setFotoUrl] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // State Input Alat Dibawa 1-Klik
  const [showAlatForm, setShowAlatForm] = useState(
    user.role === 'laden' || user.peran_hari_ini === 'laden'
  );
  const [alatProyekId, setAlatProyekId] = useState(proyekList[0]?.id || '');
  const [alatArmadaIdx, setAlatArmadaIdx] = useState(0);
  const [selectedTools, setSelectedTools] = useState<string[]>([ALAT_PROYEK_PRESETS[0]]);
  const [alatQty, setAlatQty] = useState(1);
  const [alatKondisi, setAlatKondisi] = useState<AlatDibawaKondisi>('Baik');
  const [savingAlat, setSavingAlat] = useState(false);

  const toolOptions = useMemo(() => {
    const invNames = (data.inventaris_fasilitas || []).slice(0, 6).map((i) => i.nama_item);
    return Array.from(new Set([...invNames, ...ALAT_PROYEK_PRESETS]));
  }, [data.inventaris_fasilitas]);

  const handleProyekChange = (pid: string) => {
    setSelectedProyekId(pid);
    const p = proyekList.find((x) => x.id === pid);
    const firstSub = p?.sub_pekerjaan?.[0];
    setSelectedSubId(firstSub?.id || '');
    if (firstSub) setProgres(firstSub.progres_persen);
  };

  const handleSubChange = (sid: string) => {
    setSelectedSubId(sid);
    const s = subs.find((x) => x.id === sid);
    if (s) setProgres(s.progres_persen);
  };

  const handleSubmitProgres = async () => {
    if (!selectedProyek || !activeSub) {
      onNotify('Pilih proyek dan sub-pekerjaan terlebih dahulu.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/laporan-laden', {
        method: 'POST',
        token,
        body: {
          proyek_id: selectedProyek.id,
          sub_pekerjaan_id: activeSub.id,
          progres_persen: Math.min(100, Math.max(0, Number(progres) || 0)),
          catatan: `${CATATAN_PRESETS[catatanPresetIdx] || CATATAN_PRESETS[0]} (${progres}%)`,
          foto_url: fotoUrl,
        },
      });
      setFotoUrl(undefined);
      await onRefresh();
      onNotify(
        `Laporan progres ${progres}% untuk "${activeSub.nama_sub}" berhasil dikirim real-time!`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleTool = (name: string) => {
    setSelectedTools((prev) =>
      prev.includes(name)
        ? prev.length > 1
          ? prev.filter((x) => x !== name)
          : prev
        : [...prev, name]
    );
  };

  const handleSubmitAlat = async () => {
    const proyek = proyekList.find((p) => p.id === alatProyekId) || proyekList[0];
    if (!proyek || selectedTools.length === 0) {
      onNotify('Pilih proyek tujuan dan minimal 1 alat proyek.', 'error');
      return;
    }
    const arm = data.armada[alatArmadaIdx] || data.armada[0];
    const mandorAktif =
      proyek.mandor_ditugaskan ||
      data.rotasi_mandor?.anggota?.find((a) => a.is_mandor_aktif)?.nama ||
      'Kepala Mandor';

    setSavingAlat(true);
    try {
      await apiFetch('/api/alat-dibawa', {
        method: 'POST',
        token,
        body: {
          proyek_id: proyek.id,
          nama_proyek: proyek.nama_proyek,
          armada_nama: arm ? `${arm.nama_unit} (${arm.plat_nomor})` : '-',
          mandor_nama: mandorAktif,
          catatan: `Dibawa ke ${proyek.nama_proyek} oleh ${user.nama_lengkap}`,
          items: selectedTools.map((namaAlat) => ({
            nama_alat: namaAlat,
            qty: alatQty,
            satuan: 'Unit',
            kondisi_awal: alatKondisi,
          })),
        },
      });
      setShowAlatForm(false);
      await onRefresh();
      onNotify('Log alat dibawa ke lapangan terkirim real-time ke Gudang & Manajemen!');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSavingAlat(false);
    }
  };

  if (mode === 'ALAT') {
    const panelMode =
      user.role === 'kepala_gudang' || isFullAccessRole(user.role)
        ? 'kepala_gudang'
        : user.role === 'staf_gudang'
          ? 'staf_gudang'
          : 'readonly';

    return (
      <div className="space-y-4">
        {canInputAlat && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#94A3B8]">
              Log real-time peralatan kerja yang dibawa tim dari gudang ke lokasi proyek
            </span>
            <button
              type="button"
              onClick={() => setShowAlatForm((s) => !s)}
              className="btn-silver-neu-3d min-h-[36px] px-4 py-1.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAlatForm ? 'Tutup Form Alat' : 'Catat Alat Dibawa (1-Klik)'}</span>
            </button>
          </div>
        )}

        {canInputAlat && showAlatForm && (
          <section className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="relative z-10 border-b border-slate-400/20 pb-2">
              <h3 className="text-sm font-extrabold text-[#F8FAFC] flex items-center gap-2">
                <Wrench className="w-4 h-4 text-sky-400" />
                <span>Catat Alat Dibawa ke Lapangan (100% Klik Tombol)</span>
              </h3>
            </div>

            <div className="relative z-10 space-y-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[#94A3B8] block">
                  1. Pilih Proyek Tujuan
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {proyekList.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setAlatProyekId(p.id)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        (alatProyekId || proyekList[0]?.id) === p.id
                          ? 'btn-silver-neu-3d'
                          : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {p.kode_proyek} — {p.nama_proyek}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[#94A3B8] block">
                  2. Pilih Alat yang Dibawa (Bisa Multi-Pilih)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {toolOptions.map((tool) => {
                    const isPicked = selectedTools.includes(tool);
                    return (
                      <button
                        key={tool}
                        type="button"
                        onClick={() => toggleTool(tool)}
                        className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          isPicked ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {tool}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    3. Armada Pembawa
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {data.armada.slice(0, 6).map((arm, idx) => (
                      <button
                        key={arm.id}
                        type="button"
                        onClick={() => setAlatArmadaIdx(idx)}
                        className={`px-2.5 py-1 !rounded-full text-[10px] font-extrabold cursor-pointer ${
                          alatArmadaIdx === idx ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {arm.kode_unit}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    4. Jumlah Unit per Alat
                  </span>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setAlatQty(q)}
                        className={`w-8 h-8 !rounded-full text-xs font-extrabold font-mono-num cursor-pointer ${
                          alatQty === q ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    5. Kondisi Awal
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(['Baik', 'Perlu Dicek', 'Rusak'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setAlatKondisi(k)}
                        className={`px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          alatKondisi === k ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex justify-end pt-2 border-t border-slate-400/20">
              <button
                type="button"
                disabled={savingAlat}
                onClick={handleSubmitAlat}
                className="btn-silver-neu-3d min-h-[38px] px-5 py-2 !rounded-full flex items-center gap-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {savingAlat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Kirim Daftar Alat Dibawa</span>
              </button>
            </div>
          </section>
        )}

        <AlatDibawaPanel
          data={data}
          token={token}
          mode={panelMode}
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
      </div>
    );
  }

  // mode === 'PROGRES'
  return (
    <div className={`grid grid-cols-1 ${canInputProgres ? 'lg:grid-cols-5' : ''} gap-5 items-start`}>
      {canInputProgres && (
        <section className="lg:col-span-2 dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="relative z-10 flex items-center gap-2 border-b border-slate-400/20 pb-2.5">
            <Camera className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                Kirim Laporan Progres Cepat (1-Klik)
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Pilih proyek, sub-pekerjaan, preset persentase &amp; foto bukti tanpa pengetikan panjang
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-3">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#94A3B8] block">1. Pilih Proyek</span>
              {proyekList.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">Belum ada proyek aktif di database.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {proyekList.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProyekChange(p.id)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer text-left ${
                        selectedProyek?.id === p.id
                          ? 'btn-silver-neu-3d'
                          : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {p.kode_proyek} · {p.nama_proyek}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#94A3B8] block">
                2. Pilih Sub-Pekerjaan
              </span>
              {subs.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">Belum ada sub-pekerjaan pada proyek ini.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {subs.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSubChange(s.id)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        activeSub?.id === s.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {s.nama_sub} ({s.progres_persen}%)
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedProyek && (
              <div className="neu-inset rounded-xl p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#94A3B8]">
                    Mandor:{' '}
                    <strong className="text-[#F8FAFC]">
                      {selectedProyek.mandor_ditugaskan || 'Kepala Mandor'}
                    </strong>
                  </span>
                  <span className="font-mono-num font-extrabold dark-metallic-number">
                    Progres Total: {calcProjectProgress(selectedProyek)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${calcProjectProgress(selectedProyek)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#94A3B8]">3. Capaian Progres Terbaru</span>
                <span className="text-sm font-extrabold dark-metallic-number font-mono-num">
                  {progres}%
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {PROGRES_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setProgres(pct)}
                    className={`min-h-[38px] px-2 py-1.5 !rounded-xl text-xs font-extrabold font-mono-num cursor-pointer ${
                      progres === pct ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#94A3B8] block">
                4. Preset Status Lapangan
              </span>
              <div className="flex flex-col gap-1.5">
                {CATATAN_PRESETS.map((txt, idx) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => setCatatanPresetIdx(idx)}
                    className={`px-3 py-2 !rounded-xl text-[11px] font-bold text-left cursor-pointer ${
                      catatanPresetIdx === idx ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {txt}
                  </button>
                ))}
              </div>
            </div>

            <ReceiptUpload
              token={token}
              value={fotoUrl}
              onChange={setFotoUrl}
              label="5. Foto Bukti Lapangan (Opsional)"
            />

            <button
              type="button"
              disabled={saving || !selectedProyek || !activeSub}
              onClick={handleSubmitProgres}
              className="w-full btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-full flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{saving ? 'Mengirim Laporan...' : `Kirim Laporan Progres (${progres}%)`}</span>
            </button>
          </div>
        </section>
      )}

      {/* Feed Laporan Progres Terbaru (Real-Time) */}
      <section className={`${canInputProgres ? 'lg:col-span-3' : ''} dark-metallic-card p-4 sm:p-5 space-y-3`}>
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-slate-400/20 pb-2.5">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              Feed Laporan Progres Terbaru (Real-Time)
            </h3>
          </div>
          <span className="text-xs font-extrabold font-mono-num dark-metallic-number">
            {reports.length} Laporan
          </span>
        </div>

        {reports.length === 0 ? (
          <div className="relative z-10 neu-inset rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
            Belum ada laporan progres lapangan yang masuk dari Laden atau Mandor.
          </div>
        ) : (
          <div className="relative z-10 space-y-3">
            {reports.map((rep) => (
              <article
                key={rep.id}
                className="neu-inset rounded-2xl p-3.5 sm:p-4 space-y-2 border border-slate-400/15"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-sky-400 truncate">
                      {rep.nama_proyek}
                    </p>
                    <h4 className="text-sm font-extrabold text-[#F8FAFC]">{rep.nama_sub}</h4>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-xs font-extrabold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="dark-metallic-number font-mono-num">{rep.progres_persen}%</span>
                  </span>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">{rep.catatan}</p>

                {rep.foto_url && (
                  <img
                    src={rep.foto_url}
                    alt="Dokumentasi Progres"
                    className="w-full max-h-56 object-cover rounded-xl border border-slate-600/40"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8] pt-1.5 border-t border-slate-400/15">
                  <span>
                    Pelapor: <strong className="text-[#F8FAFC]">{rep.pelapor_nama}</strong> (
                    {ROLE_LABELS[rep.pelapor_role] || rep.pelapor_role})
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Clock className="w-3.5 h-3.5" />
                    {formatTanggal(rep.tanggal)} · {rep.waktu} WIB
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
