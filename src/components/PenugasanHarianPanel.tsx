import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Crown,
  Loader2,
  Search,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  DAILY_FIELD_ROLES,
  DAILY_FIELD_ROLE_LABELS,
  type AppDataset,
  type DailyFieldRole,
  type FieldWorkerAssignment,
  type UserProfile,
} from '../types';
import {
  DAILY_ROLE_BADGE_STYLES,
  DAILY_ROLE_SOURCE_LABELS,
  buildFieldWorkerRoster,
  getTodayWibDateStr,
} from '../utils/dailyRole';
import { formatJamWib, formatTanggal } from '../utils/format';

interface PenugasanHarianPanelProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  compact?: boolean;
  effectiveDailyRole?: DailyFieldRole;
}

const ROLE_ICON_MAP: Record<DailyFieldRole, React.ComponentType<{ className?: string }>> = {
  mandor: Crown,
  laden: ClipboardList,
  driver: Truck,
  karyawan_lapangan: UserCheck,
};

export const PenugasanHarianPanel: React.FC<PenugasanHarianPanelProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
  compact = false,
  effectiveDailyRole,
}) => {
  const [search, setSearch] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [optimisticRoles, setOptimisticRoles] = useState<Record<string, DailyFieldRole>>({});
  const todayWib = useMemo(() => getTodayWibDateStr(), []);

  const canManage =
    user.role === 'kepala_mandor' ||
    user.role === 'admin_kantor' ||
    user.role === 'direktur_utama' ||
    user.role === 'mandor' ||
    effectiveDailyRole === 'mandor';

  const roster = useMemo(() => {
    const base = buildFieldWorkerRoster(data);
    return base.map((w) =>
      optimisticRoles[w.key]
        ? { ...w, peran_hari_ini: optimisticRoles[w.key] }
        : w
    );
  }, [data, optimisticRoles]);

  const absenTodayByKey = useMemo(() => {
    const map = new Map<string, { jam_masuk?: string; status?: string }>();
    for (const a of data.absensi || []) {
      if (a.tanggal.slice(0, 10) !== todayWib) continue;
      if (a.user_id) map.set(a.user_id, { jam_masuk: a.jam_masuk, status: a.status || a.status_masuk });
      map.set(a.nama_karyawan.trim().toLowerCase(), {
        jam_masuk: a.jam_masuk,
        status: a.status || a.status_masuk,
      });
    }
    return map;
  }, [data.absensi, todayWib]);

  const counts = useMemo(() => {
    const acc: Record<DailyFieldRole, number> = {
      mandor: 0,
      laden: 0,
      driver: 0,
      karyawan_lapangan: 0,
    };
    for (const w of roster) {
      acc[w.peran_hari_ini] += 1;
    }
    return acc;
  }, [roster]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (w) =>
        w.nama.toLowerCase().includes(q) ||
        w.email.toLowerCase().includes(q) ||
        w.keahlian.toLowerCase().includes(q) ||
        DAILY_FIELD_ROLE_LABELS[w.peran_hari_ini].toLowerCase().includes(q)
    );
  }, [roster, search]);

  const handleRoleChange = async (worker: FieldWorkerAssignment, nextRole: DailyFieldRole) => {
    if (nextRole === worker.peran_hari_ini) return;
    setSavingKey(worker.key);
    setOptimisticRoles((prev) => ({ ...prev, [worker.key]: nextRole }));
    try {
      await apiFetch('/api/penugasan-harian', {
        method: 'POST',
        token,
        body: {
          email: worker.email,
          profile_id: worker.profile_id,
          anggota_id: worker.anggota_id,
          nama: worker.nama,
          peran_hari_ini: nextRole,
          mode: 'assign',
        },
      });
      await onRefresh();
      setOptimisticRoles((prev) => {
        const next = { ...prev };
        delete next[worker.key];
        return next;
      });
      onNotify(
        `${worker.nama} sekarang bertugas sebagai ${DAILY_FIELD_ROLE_LABELS[nextRole]} hari ini (tersinkron real-time).`
      );
    } catch (err) {
      setOptimisticRoles((prev) => {
        const next = { ...prev };
        delete next[worker.key];
        return next;
      });
      onNotify((err as Error).message || 'Gagal memperbarui peran harian.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="silver-frame-3d">
      <div className="neu-surface p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#F8FAFC]">
                Penugasan Harian Tim Lapangan
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {formatTanggal(todayWib)} · Ganti peran harian pekerja (1 akun tetap) secara real-time tanpa membuat akun baru
              </p>
            </div>
          </div>

          <div className="neu-inset flex items-center gap-2 px-3 py-2 w-full lg:w-64">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pekerja atau peran..."
              className="w-full bg-transparent text-xs font-semibold text-[#F8FAFC] placeholder:text-[#94A3B8]/70 outline-none"
            />
          </div>
        </div>

        {/* Ringkasan Jumlah per Peran Hari Ini */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(['mandor', 'laden', 'driver', 'karyawan_lapangan'] as DailyFieldRole[]).map((role) => {
            const Icon = ROLE_ICON_MAP[role];
            return (
              <div
                key={role}
                className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${DAILY_ROLE_BADGE_STYLES[role]}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-bold truncate">
                    {DAILY_FIELD_ROLE_LABELS[role]}
                  </span>
                </div>
                <span className="text-sm font-extrabold font-mono-num shrink-0">
                  {counts[role]}
                </span>
              </div>
            );
          })}
        </div>

        {/* Tabel Desktop */}
        <div className={`hidden md:block overflow-x-auto ${compact ? 'max-h-[380px] overflow-y-auto' : ''}`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider">
                <th className="py-3 pr-4">Nama Pekerja</th>
                <th className="py-3 px-4">Keahlian / Jabatan</th>
                <th className="py-3 px-4">Status Hari Ini</th>
                <th className="py-3 px-4">Diperbarui</th>
                <th className="py-3 pl-4 text-right">Peran Tugas Hari Ini</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/15 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#94A3B8]">
                    Tidak ada pekerja lapangan yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              ) : (
                filtered.map((worker) => {
                  const isSaving = savingKey === worker.key;
                  const abs =
                    (worker.profile_id ? absenTodayByKey.get(worker.profile_id) : undefined) ||
                    absenTodayByKey.get(worker.nama.trim().toLowerCase());
                  return (
                    <tr key={worker.key}>
                      <td className="py-3 pr-4">
                        <p className="font-bold text-[#F8FAFC] whitespace-nowrap">{worker.nama}</p>
                        <p className="text-[11px] text-[#94A3B8] truncate max-w-[200px]">
                          {worker.email}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{worker.keahlian}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {abs?.jam_masuk ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Masuk {formatJamWib(abs.jam_masuk)} WIB
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#94A3B8]">Belum absen</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-[#94A3B8] whitespace-nowrap">
                        {worker.source ? (
                          <span>
                            {DAILY_ROLE_SOURCE_LABELS[worker.source]}
                            {worker.updated_at ? ` · ${formatJamWib(worker.updated_at)} WIB` : ''}
                          </span>
                        ) : (
                          <span>Default ({DAILY_FIELD_ROLE_LABELS[worker.base_role]})</span>
                        )}
                      </td>
                      <td className="py-3 pl-4 text-right whitespace-nowrap">
                        {canManage ? (
                          <div className="inline-flex items-center gap-2 justify-end">
                            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />}
                            <select
                              aria-label={`Peran hari ini untuk ${worker.nama}`}
                              value={worker.peran_hari_ini}
                              disabled={isSaving}
                              onChange={(e) =>
                                handleRoleChange(worker, e.target.value as DailyFieldRole)
                              }
                              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-extrabold outline-none cursor-pointer bg-[#0F1117] disabled:opacity-60 ${DAILY_ROLE_BADGE_STYLES[worker.peran_hari_ini]}`}
                            >
                              {DAILY_FIELD_ROLES.map((roleOpt) => (
                                <option key={roleOpt} value={roleOpt} className="bg-[#0F1117] text-slate-100">
                                  {DAILY_FIELD_ROLE_LABELS[roleOpt]}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold ${DAILY_ROLE_BADGE_STYLES[worker.peran_hari_ini]}`}
                          >
                            {DAILY_FIELD_ROLE_LABELS[worker.peran_hari_ini]}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Kartu Responsif Mobile */}
        <div className="md:hidden space-y-2.5">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#94A3B8]">
              Tidak ada pekerja lapangan yang cocok dengan pencarian Anda.
            </p>
          ) : (
            filtered.map((worker) => {
              const isSaving = savingKey === worker.key;
              const abs =
                (worker.profile_id ? absenTodayByKey.get(worker.profile_id) : undefined) ||
                absenTodayByKey.get(worker.nama.trim().toLowerCase());
              return (
                <div key={worker.key} className="neu-inset p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F8FAFC] truncate">{worker.nama}</p>
                      <p className="text-[11px] text-[#94A3B8] truncate">{worker.keahlian}</p>
                      <p className="text-[10px] text-slate-400 truncate">{worker.email}</p>
                    </div>
                    {abs?.jam_masuk && (
                      <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                        {formatJamWib(abs.jam_masuk)} WIB
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-400/15">
                    <span className="text-[10px] text-[#94A3B8]">
                      {worker.source
                        ? DAILY_ROLE_SOURCE_LABELS[worker.source]
                        : `Default: ${DAILY_FIELD_ROLE_LABELS[worker.base_role]}`}
                    </span>
                    {canManage ? (
                      <div className="flex items-center gap-1.5">
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />}
                        <select
                          aria-label={`Peran hari ini untuk ${worker.nama}`}
                          value={worker.peran_hari_ini}
                          disabled={isSaving}
                          onChange={(e) =>
                            handleRoleChange(worker, e.target.value as DailyFieldRole)
                          }
                          className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-extrabold outline-none bg-[#0F1117] disabled:opacity-60 ${DAILY_ROLE_BADGE_STYLES[worker.peran_hari_ini]}`}
                        >
                          {DAILY_FIELD_ROLES.map((roleOpt) => (
                            <option key={roleOpt} value={roleOpt} className="bg-[#0F1117] text-slate-100">
                              {DAILY_FIELD_ROLE_LABELS[roleOpt]}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${DAILY_ROLE_BADGE_STYLES[worker.peran_hari_ini]}`}
                      >
                        {DAILY_FIELD_ROLE_LABELS[worker.peran_hari_ini]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
