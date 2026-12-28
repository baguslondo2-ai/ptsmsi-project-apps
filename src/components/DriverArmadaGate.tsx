import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogOut,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AppDataset, Armada, LogPemakaianArmada, UserProfile } from '../types';
import { evaluateFleetHealth } from '../utils/fleetMaintenance';
import { formatTanggal } from '../utils/format';

interface DriverArmadaGateProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  todayWib: string;
  onSelected: (updatedUser: UserProfile, armadaId: string) => Promise<void>;
  onLogout: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const DriverArmadaGate: React.FC<DriverArmadaGateProps> = ({
  token,
  user,
  data,
  todayWib,
  onSelected,
  onLogout,
  onNotify,
}) => {
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const healthList = useMemo(() => evaluateFleetHealth(data.armada || []), [data.armada]);

  // Peta unit yang sedang dipakai oleh driver lain hari ini
  const occupiedByMap = useMemo(() => {
    const map = new Map<string, LogPemakaianArmada>();
    for (const log of data.log_pemakaian_armada || []) {
      if (log.tanggal !== todayWib || log.status !== 'Sedang Dipakai') continue;
      if (log.driver_id === user.id) continue;
      if (log.armada_id) map.set(log.armada_id, log);
      if (log.kode_unit && log.kode_unit !== '-') map.set(log.kode_unit, log);
    }
    return map;
  }, [data.log_pemakaian_armada, todayWib, user.id]);

  const availableCount = useMemo(() => {
    return healthList.filter(
      (h) => !occupiedByMap.has(h.unit.id) && !occupiedByMap.has(h.unit.kode_unit)
    ).length;
  }, [healthList, occupiedByMap]);

  const handleChooseArmada = async (unit: Armada) => {
    setErrorMsg(null);
    setSubmittingId(unit.id);
    try {
      const res = await apiFetch<{
        success: boolean;
        armada_aktif_id: string;
        tanggal_armada_aktif: string;
        user?: UserProfile;
      }>('/api/driver/pilih-armada', {
        method: 'POST',
        token,
        body: {
          armada_id: unit.id,
          kode_unit: unit.kode_unit,
          nama_armada: unit.nama_unit,
          plat_nomor: unit.plat_nomor,
          tanggal: todayWib,
        },
      });
      const updatedUser: UserProfile = res.user
        ? { ...user, ...res.user }
        : {
            ...user,
            armada_aktif_id: res.armada_aktif_id || unit.id,
            tanggal_armada_aktif: res.tanggal_armada_aktif || todayWib,
          };
      onNotify(
        `Armada ${unit.kode_unit} (${unit.plat_nomor}) aktif dipakai hari ini. Notifikasi dikirim ke Kepala Mandor & Direktur Teknik.`
      );
      await onSelected(updatedUser, res.armada_aktif_id || unit.id);
    } catch (err) {
      const msg = (err as Error).message;
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-architectural-canvas text-[#F8FAFC] px-4 py-6 sm:px-6 md:py-10">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Gerbang Utama Header */}
        <div className="dark-metallic-card p-5 sm:p-6 space-y-4">
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-slate-400/30 flex items-center justify-center shrink-0">
                <Truck className="w-6 h-6 text-[#F8FAFC]" />
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-sky-400">
                  Verifikasi Operasional Driver · {formatTanggal(todayWib)}
                </p>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#F8FAFC]">
                  Pilih Armada yang Anda Pakai Hari Ini
                </h1>
                <p className="text-xs text-[#94A3B8] leading-relaxed max-w-2xl">
                  Halo <strong className="text-[#F8FAFC]">{user.nama_lengkap}</strong>. Sebelum masuk ke
                  Dashboard Driver, silakan pilih 1 unit armada yang Anda operasikan hari ini.
                  Pilihan akan dicatat di Log Pemakaian Armada &amp; dikirim ke Kepala Mandor serta
                  Direktur Teknik.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="btn-neu min-h-[38px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer self-start sm:self-center shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Keluar</span>
            </button>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-400/15">
            <div className="neu-inset p-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94A3B8]">Total Unit Armada</span>
              <span className="text-lg font-bold dark-metallic-number font-mono-num">
                {healthList.length}
              </span>
            </div>
            <div className="neu-inset p-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94A3B8]">Unit Tersedia</span>
              <span className="text-lg font-bold dark-metallic-number font-mono-num">
                {availableCount}
              </span>
            </div>
            <div className="neu-inset p-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94A3B8]">Sedang Dipakai Driver Lain</span>
              <span className="text-lg font-bold dark-metallic-number font-mono-num">
                {healthList.length - availableCount}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="relative z-10 rounded-xl border border-rose-500/50 bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Daftar Unit Armada (strictly grid-cols-1 on mobile) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {healthList.map((h) => {
            const occupiedLog =
              occupiedByMap.get(h.unit.id) || occupiedByMap.get(h.unit.kode_unit);
            const isOccupied = Boolean(occupiedLog);
            const urgent = h.hasH7Alert || h.hasCraneAlert;
            const isBusy = submittingId === h.unit.id;

            return (
              <div
                key={h.unit.id}
                className={`dark-metallic-card p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                  isOccupied ? 'opacity-80' : ''
                }`}
              >
                <div className="relative z-10 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-extrabold text-sky-400 font-mono-num">
                      {h.unit.kode_unit} · {h.unit.plat_nomor}
                    </span>
                    {isOccupied ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0 text-right leading-tight">
                        <UserCheck className="w-3 h-3 shrink-0" />
                        <span>Sedang Dipakai {occupiedLog?.driver_nama}</span>
                      </span>
                    ) : urgent ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/40 shrink-0">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Perlu Cek H-7</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shrink-0">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Tersedia</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] leading-snug">
                      {h.unit.nama_unit}
                    </h2>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      Kategori: {h.unit.kategori_armada || h.unit.jenis}
                      {h.hasCrane ? ' · Equipped Boom Crane' : ''}
                    </p>
                  </div>

                  <div className="neu-inset p-2.5 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#94A3B8]">Penanggung Jawab</span>
                      <span className="font-bold text-[#E2E8F0] text-right">
                        {h.unit.pemegang || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#94A3B8]">Kondisi Unit</span>
                      <span
                        className={`font-bold ${
                          h.unit.kondisi === 'Baik'
                            ? 'text-emerald-300'
                            : h.unit.kondisi === 'Perlu Servis'
                              ? 'text-amber-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {h.unit.kondisi || 'Baik'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative z-10">
                  {isOccupied ? (
                    <button
                      type="button"
                      disabled
                      className="btn-neu w-full min-h-[42px] px-4 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 opacity-60 cursor-not-allowed text-[#94A3B8]"
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>Sedang Dipakai {occupiedLog?.driver_nama}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(submittingId)}
                      onClick={() => handleChooseArmada(h.unit)}
                      className="btn-silver-neu-3d w-full min-h-[42px] px-4 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      )}
                      <span>{isBusy ? 'Mengaktifkan...' : 'Gunakan Armada Ini'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {healthList.length === 0 && (
          <div className="dark-metallic-card p-10 text-center space-y-2">
            <Truck className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <p className="text-sm font-bold text-[#F8FAFC]">Belum ada unit armada terdaftar.</p>
            <p className="text-xs text-[#94A3B8]">
              Hubungi Admin Aplikasi atau Direktur Teknik untuk menambahkan unit armada.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
