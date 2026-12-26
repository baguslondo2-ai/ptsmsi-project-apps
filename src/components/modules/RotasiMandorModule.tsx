import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Crown,
  History,
  RefreshCcw,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isOfficeOrSuperAdmin,
  type AppDataset,
  type DailyFieldRole,
  type UserProfile,
} from '../../types';
import { formatTanggal } from '../../utils/format';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { FeatureHeader } from '../FeatureHeader';
import { ManifestTimPanel } from '../ManifestTimPanel';
import { PenugasanHarianPanel } from '../PenugasanHarianPanel';

interface RotasiMandorModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  effectiveDailyRole?: DailyFieldRole;
}

export const RotasiMandorModule: React.FC<RotasiMandorModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
  effectiveDailyRole,
}) => {
  const rotasi = data.rotasi_mandor;
  const anggota = useMemo(() => rotasi?.anggota || [], [rotasi?.anggota]);
  const riwayat = useMemo(() => rotasi?.riwayat || [], [rotasi?.riwayat]);
  const [catatan, setCatatan] = useState('Rotasi jadwal tugas mandor harian lapangan');
  const [savingId, setSavingId] = useState<string | null>(null);

  const canRotate =
    isOfficeOrSuperAdmin(user.role) ||
    user.role === 'kepala_mandor' ||
    user.role === 'mandor' ||
    effectiveDailyRole === 'mandor';

  const activeMandor = anggota.find((a) => a.is_mandor_aktif) || null;

  const handleAssignMandor = async (anggotaId: string, nama: string) => {
    setSavingId(anggotaId);
    try {
      await apiFetch('/api/rotasi-mandor', {
        method: 'POST',
        token,
        body: {
          anggota_id: anggotaId,
          catatan: catatan.trim() || 'Rotasi harian tim lapangan',
        },
      });
      await onRefresh();
      onNotify(`${nama} ditunjuk sebagai Mandor aktif hari ini. Hak akses otomatis berpindah.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <FeatureHeader
        title="Penugasan Harian & Rotasi Tim (8 Anggota)"
        subtitle="Atur peran harian pekerja lapangan (Mandor, Laden, Driver, Karyawan Lapangan) secara real-time dengan 1 akun tetap"
        icon={RefreshCcw}
        user={user}
      />

      {/* A. Panel Penugasan Harian Tim Lapangan (Real-Time Dropdown) */}
      <PenugasanHarianPanel
        token={token}
        user={user}
        data={data}
        onRefresh={onRefresh}
        onNotify={onNotify}
        effectiveDailyRole={effectiveDailyRole}
      />

      {/* B. Manifest Keberangkatan & Alat Dibawa (Sinkron Real-Time Driver & Laden) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ManifestTimPanel
          data={data}
          user={user}
          token={token}
          canCreate={canRotate}
          canUpdateStatus={canRotate}
          compact
          title="Tim & Armada Berangkat Hari Ini"
          subtitle="Tersinkron otomatis dengan input Manifest Driver."
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
        <AlatDibawaPanel
          data={data}
          token={token}
          mode="readonly"
          compact
          title="Alat Dibawa ke Lapangan (Input Laden)"
          subtitle="Daftar alat kerja yang dibawa tim hari ini."
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
      </div>

      {/* Highlight Mandor Aktif Hari Ini */}
      <div className="silver-frame-3d">
        <div className="neu-surface p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Mandor Aktif Hari Ini · {rotasi?.nama_tim || 'Tim Lapangan A (8 Anggota)'}
              </p>
              <h2 className="text-xl font-extrabold text-[#F8FAFC]">
                {activeMandor ? activeMandor.nama : 'Belum ada Mandor ditunjuk'}
              </h2>
              {activeMandor && (
                <p className="text-xs text-[#94A3B8]">
                  {activeMandor.keahlian} · {activeMandor.email} · Sejak{' '}
                  {formatTanggal(activeMandor.tanggal_ditunjuk)}
                </p>
              )}
            </div>
          </div>

          {canRotate && (
            <div className="w-full md:w-80 space-y-1">
              <label className="text-[10px] font-bold uppercase text-[#94A3B8]">
                Catatan Rotasi Sebelum Memilih
              </label>
              <input
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Shift lapangan koridor selatan"
                className="w-full min-h-[38px] px-3 py-1.5 neu-inset text-xs text-[#F8FAFC] outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* 8 Anggota Grid */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-extrabold text-[#F8FAFC]">
            Daftar 8 Anggota Tim Rotasi ({anggota.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {anggota.map((person, idx) => (
            <div key={person.id} className="silver-frame-3d">
              <div className="neu-surface p-4 flex flex-col justify-between gap-3 h-full">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-[#94A3B8]">
                      Anggota #{idx + 1}
                    </span>
                    {person.is_mandor_aktif ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/40 inline-flex items-center gap-1">
                        <Crown className="w-3 h-3" />
                        MANDOR AKTIF
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-800 text-[#94A3B8] border border-slate-700/60">
                        {person.peran_normal === 'laden' ? 'Laden' : 'Karyawan Lapangan'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-extrabold text-[#F8FAFC]">{person.nama}</p>
                  <p className="text-[11px] text-[#94A3B8]">{person.keahlian}</p>
                  <p className="text-[11px] text-slate-400 truncate">{person.email}</p>
                  <p className="text-[11px] text-slate-400">{person.no_hp}</p>
                </div>

                {canRotate && (
                  <button
                    type="button"
                    disabled={person.is_mandor_aktif || savingId !== null}
                    onClick={() => handleAssignMandor(person.id, person.nama)}
                    className={`w-full min-h-[38px] px-3 py-2 !rounded-xl text-[11px] font-extrabold cursor-pointer disabled:opacity-50 ${
                      person.is_mandor_aktif ? 'btn-neu' : 'btn-silver-neu-3d'
                    }`}
                  >
                    {person.is_mandor_aktif
                      ? 'Sedang Menjadi Mandor'
                      : savingId === person.id
                        ? 'Memindahkan Akses...'
                        : 'Tunjuk Jadi Mandor'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Riwayat Rotasi */}
      <div className="silver-frame-3d">
        <div className="neu-surface p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">
              Riwayat Pergantian Mandor
            </h3>
          </div>
          {riwayat.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">Belum ada riwayat rotasi.</p>
          ) : (
            <div className="space-y-2">
              {riwayat.slice(0, 12).map((log) => (
                <div
                  key={log.id}
                  className="neu-inset px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                >
                  <div>
                    <span className="font-bold text-amber-400">{log.mandor_baru_nama}</span>{' '}
                    <span className="text-[#94A3B8]">menggantikan</span>{' '}
                    <span className="font-semibold text-[#F8FAFC]">{log.mandor_sebelumnya_nama}</span>
                    {log.catatan && (
                      <p className="text-[11px] text-[#94A3B8] mt-0.5">{log.catatan}</p>
                    )}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1 shrink-0">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {formatTanggal(log.tanggal)} · oleh {log.ditunjuk_oleh}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
