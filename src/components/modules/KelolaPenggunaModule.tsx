import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import {
  DEFAULT_ROLE_PERMISSIONS,
  OPERATIONAL_MODULES,
  OPERATIONAL_ROLES,
  ROLE_LABELS,
  type ModuleId,
  type OperationalModuleId,
  type OperationalRole,
  type UserProfile,
  type UserRole,
} from '../../types';
import { formatTanggal } from '../../utils/format';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { FeatureHeader } from '../FeatureHeader';

interface KelolaPenggunaModuleProps {
  token: string;
  user: UserProfile;
  currentUserId: string;
  onRbacSaved: (updated: Record<UserRole, ModuleId[]>) => void;
  onUsersChanged: () => Promise<void>;
}

const MODULE_LABELS: Record<OperationalModuleId, string> = {
  dashboard: 'Dashboard & Laporan',
  proyek: 'Penambahan Pekerjaan',
  progres_pekerjaan: 'Progres Pekerjaan',
  persiapan_keberangkatan: 'Persiapan Keberangkatan',
  arus_kas: 'Arus Kas Rekening',
  pengeluaran: 'Pengeluaran',
  material: 'Gudang & Fasilitas',
  gudang_pengajuan: 'Pengajuan',
  rotasi_mandor: 'Tim & Absensi',
  driver_armada: 'Armada & Perawatan',
  payroll: 'Gaji, Makan & BBM',
  piutang: 'Piutang & Tempo',
  dashboard_karyawan: 'Dashboard Karyawan',
};

export const KelolaPenggunaModule: React.FC<KelolaPenggunaModuleProps> = ({
  token,
  user,
  currentUserId,
  onRbacSaved,
  onUsersChanged,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [rbacMatrix, setRbacMatrix] = useState<Record<UserRole, ModuleId[]>>(
    structuredClone(DEFAULT_ROLE_PERMISSIONS)
  );
  const [loading, setLoading] = useState(true);
  const [savingRbac, setSavingRbac] = useState(false);
  const [syncingStaffSeed, setSyncingStaffSeed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form tambah pengguna manual
  const [showAddForm, setShowAddForm] = useState(false);
  const [newNama, setNewNama] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>('karyawan_lapangan');
  const [newJabatan, setNewJabatan] = useState('');
  const [newStatus, setNewStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');

  // Pilihan role untuk antrean pending
  const [pendingRoleChoice, setPendingRoleChoice] = useState<Record<string, UserRole>>({});

  // Visibility password per baris tabel
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});

  // Edit user modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editJabatan, setEditJabatan] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('karyawan_lapangan');
  const [editStatus, setEditStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');

  // Hapus user modal konfirmasi
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        users: UserProfile[];
        role_permissions: Record<UserRole, ModuleId[]>;
      }>('/api/users', { token });
      setUsers(res.users);
      if (res.role_permissions) {
        const cleaned = { ...DEFAULT_ROLE_PERMISSIONS };
        for (const rKey of Object.keys(res.role_permissions) as UserRole[]) {
          const arr = Array.isArray(res.role_permissions[rKey])
            ? res.role_permissions[rKey]
            : [];
          cleaned[rKey] = Array.from(
            new Set(
              arr.map((m) => {
                const s = m as string;
                if (s === 'inventaris_fasilitas') return 'material' as ModuleId;
                if (s === 'absensi_karyawan') return 'rotasi_mandor' as ModuleId;
                if (s === 'armada') return 'driver_armada' as ModuleId;
                if (s === 'makan_bbm') return 'payroll' as ModuleId;
                if (s === 'laporan_laden') return 'proyek' as ModuleId;
                return m;
              })
            )
          );
        }
        setRbacMatrix(cleaned);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'hidden') return;
      fetchAll();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchAll]);

  // Sinkronisasi Real-Time antar perangkat untuk public.profiles & public.rbac_settings
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;
    let debounceTimer: number | undefined;
    const triggerRealtimeRefresh = () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        fetchAll();
        onUsersChanged();
      }, 250);
    };

    const channel = client
      .channel('profiles-sync-users-panel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, triggerRealtimeRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rbac_settings' }, triggerRealtimeRefresh)
      .subscribe();

    return () => {
      window.clearTimeout(debounceTimer);
      client.removeChannel(channel);
    };
  }, [fetchAll, onUsersChanged]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.status_akun === 'Pending'),
    [users]
  );

  const managedUsers = useMemo(() => {
    const base = users.filter((u) => u.status_akun !== 'Pending');
    const q = userSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (u) =>
        u.nama_lengkap.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (ROLE_LABELS[u.role] || '').toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleSeedFieldStaff = async () => {
    setError(null);
    setFeedback(null);
    setSyncingStaffSeed(true);
    try {
      const res = await apiFetch<{
        insertedCount: number;
        totalCatalog: number;
        users: UserProfile[];
      }>('/api/users/seed-field-staff', {
        method: 'POST',
        token,
      });
      if (Array.isArray(res.users)) {
        setUsers(res.users);
      } else {
        await fetchAll();
      }
      await onUsersChanged();
      setFeedback(
        res.insertedCount > 0
          ? `${res.insertedCount} akun karyawan lapangan PT SMSI berhasil ditambahkan ke tab Pengguna & RBAC.`
          : `Seluruh ${res.totalCatalog} akun karyawan lapangan PT SMSI sudah tersinkron di tab Pengguna & RBAC.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSyncingStaffSeed(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiFetch<{ user: UserProfile }>('/api/users', {
        method: 'POST',
        token,
        body: {
          nama_lengkap: newNama,
          email: newEmail,
          password: newPassword,
          role: newRole,
          jabatan: newJabatan || ROLE_LABELS[newRole],
          status_akun: newStatus,
        },
      });
      setNewNama('');
      setNewEmail('');
      setNewPassword('');
      setShowNewPassword(false);
      setNewJabatan('');
      setShowAddForm(false);
      setFeedback('Pengguna baru berhasil ditambahkan ke daftar dan siap digunakan untuk login.');
      await fetchAll();
      await onUsersChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePendingAction = async (userItem: UserProfile, action: 'APPROVE' | 'REJECT') => {
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const chosenRole = pendingRoleChoice[userItem.id] || userItem.role || 'karyawan_lapangan';
      await apiFetch(`/api/users/${userItem.id}`, {
        method: 'PATCH',
        token,
        body: {
          action,
          role: chosenRole,
          jabatan: userItem.jabatan_diajukan || userItem.jabatan,
        },
      });
      setFeedback(
        action === 'APPROVE'
          ? `Akun ${userItem.nama_lengkap} disetujui & diaktifkan sebagai ${ROLE_LABELS[chosenRole]}.`
          : `Pendaftaran ${userItem.nama_lengkap} ditolak.`
      );
      await fetchAll();
      await onUsersChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        nama_lengkap: editNama,
        email: editEmail,
        jabatan: editJabatan,
        role: editRole,
        status_akun: editStatus,
      };
      if (editPassword.trim().length > 0) {
        payload.password = editPassword.trim();
      }
      await apiFetch<{ user: UserProfile }>(`/api/users/${editingUser.id}`, {
        method: 'PATCH',
        token,
        body: payload,
      });
      setEditingUser(null);
      setEditPassword('');
      setShowEditPassword(false);
      setFeedback(`Data, username/email & password ${editNama} berhasil diperbarui.`);
      await fetchAll();
      await onUsersChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUser) return;
    const targetId = deletingUser.id;
    const removedName = deletingUser.nama_lengkap;
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/users/${targetId}`, {
        method: 'DELETE',
        token,
      });
      setUsers((prev) => prev.filter((u) => u.id !== targetId));
      setDeletingUser(null);
      setFeedback(`Akun ${removedName} berhasil dihapus permanen dari Supabase.`);
      await fetchAll();
      await onUsersChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleQuickStatus = async (u: UserProfile) => {
    setError(null);
    setFeedback(null);
    const nextStatus = u.status_akun === 'Aktif' ? 'Nonaktif' : 'Aktif';
    try {
      await apiFetch<{ user: UserProfile }>(`/api/users/${u.id}`, {
        method: 'PATCH',
        token,
        body: { status_akun: nextStatus },
      });
      setFeedback(`Status akun ${u.nama_lengkap} diubah menjadi ${nextStatus}.`);
      await fetchAll();
      await onUsersChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleMatrixPermission = (role: OperationalRole, mod: OperationalModuleId) => {
    setRbacMatrix((prev) => {
      const current = prev[role] || [];
      const exists = current.includes(mod);
      const updated = exists
        ? current.filter((m) => m !== mod)
        : [...current, mod];
      return {
        ...prev,
        [role]: updated,
      };
    });
  };

  const handleSaveRbac = async () => {
    setError(null);
    setFeedback(null);
    setSavingRbac(true);
    try {
      const res = await apiFetch<{ role_permissions: Record<UserRole, ModuleId[]> }>('/api/rbac', {
        method: 'PUT',
        token,
        body: { role_permissions: rbacMatrix },
      });
      setRbacMatrix(res.role_permissions);
      onRbacSaved(res.role_permissions);
      setFeedback('Konfigurasi matriks hak akses RBAC berhasil disimpan & diterapkan real-time.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingRbac(false);
    }
  };

  return (
    <BentoContainer className="space-y-6">
      <BentoCard>
        <FeatureHeader
          icon={Shield}
          title="Kelola Pengguna & Pengaturan RBAC"
          subtitle="Manajemen akun operasional, persetujuan pendaftaran baru, dan matriks hak akses modul"
          user={user}
        />
      </BentoCard>

      {/* Toolbar Aksi */}
      <BentoCard className="silver-frame-3d">
        <div className="neu-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#94A3B8]">
            {managedUsers.length} akun aktif/terkelola · {pendingUsers.length} menunggu persetujuan
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSeedFieldStaff}
              disabled={syncingStaffSeed || loading}
              className="btn-neu min-h-[42px] px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <UserCheck className={`w-3.5 h-3.5 text-[#CBD5E1] ${syncingStaffSeed ? 'animate-pulse' : ''}`} />
              <span>{syncingStaffSeed ? 'Menyinkronkan...' : 'Sinkron 30 Karyawan'}</span>
            </button>
            <button
              type="button"
              onClick={() => fetchAll()}
              disabled={loading}
              className="btn-neu min-h-[42px] px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#CBD5E1] ${loading ? 'animate-spin' : ''}`} />
              <span>Sinkron Akun</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((s) => !s)}
              className="btn-silver-neu-3d min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Tambah Pengguna Manual</span>
            </button>
          </div>
        </div>
      </BentoCard>

      {error && (
        <div className="neu-surface p-3.5 border border-[#EF4444]/35 bg-[#EF4444]/10 text-xs font-semibold text-[#EF4444]">
          {error}
        </div>
      )}

      {feedback && (
        <div className="neu-surface p-3.5 border border-[#22C55E]/35 bg-[#22C55E]/10 text-xs font-semibold text-[#22C55E] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 1. Form Tambah Pengguna Secara Manual */}
      {showAddForm && (
        <BentoCard className="silver-frame-3d">
          <form onSubmit={handleCreateUser} className="neu-surface p-5 space-y-4">
            <h3 className="text-base font-bold text-[#F8FAFC]">Tambah Akun Baru (Manual)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#94A3B8]">Nama Lengkap</label>
              <input
                type="text"
                required
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                placeholder="Contoh: Rudi Hartono"
                className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#94A3B8]">Username / Email Login</label>
              <input
                type="text"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="rudi.hartono atau rudi@ptsmsi.co.id"
                className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#94A3B8]">Password</label>
              <div className="neu-inset flex items-center gap-2 px-3.5 py-2">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 4 karakter"
                  className="w-full bg-transparent text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((s) => !s)}
                  className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 cursor-pointer"
                  aria-label="Lihat password baru"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#94A3B8]">Role / Hak Akses</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
              >
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#94A3B8]">Jabatan</label>
              <input
                type="text"
                value={newJabatan}
                onChange={(e) => setNewJabatan(e.target.value)}
                placeholder="Contoh: Supervisor Area Cikokol"
                className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#94A3B8]">Status Akun</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as 'Aktif' | 'Nonaktif')}
                className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-silver-neu-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>Simpan Pengguna</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* 2. Antrean Pendaftaran Baru (Pending) */}
      <BentoCard className="silver-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-[#CBD5E1] shrink-0" />
              <div>
                <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <span>Pendaftaran Baru (Pending)</span>
                  {pendingUsers.length > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#0F172A] text-white text-[11px] font-bold font-mono-num">
                      {pendingUsers.length}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Pendaftaran mandiri dari halaman Login yang menunggu persetujuan &amp; penentuan role
                </p>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-6 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#CBD5E1]" />
            </div>
          ) : pendingUsers.length === 0 ? (
            <div className="neu-inset p-4 text-xs text-[#94A3B8] text-center">
              Tidak ada pendaftaran akun baru yang menunggu persetujuan.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingUsers.map((u) => {
                const selectedRole = pendingRoleChoice[u.id] || 'karyawan_lapangan';
                return (
                  <div
                    key={u.id}
                    className="neu-surface-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#F59E0B]/35"
                  >
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[#F8FAFC]">{u.nama_lengkap}</p>
                    <p className="text-xs text-[#94A3B8] font-mono-num">{u.email}</p>
                    <p className="text-xs text-[#94A3B8]">
                      Jabatan Diajukan: <span className="font-bold text-[#F8FAFC]">{u.jabatan_diajukan || u.jabatan}</span> · Daftar: {formatTanggal(u.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={selectedRole}
                      onChange={(e) =>
                        setPendingRoleChoice((prev) => ({
                          ...prev,
                          [u.id]: e.target.value as UserRole,
                        }))
                      }
                      aria-label={`Pilih role untuk ${u.nama_lengkap}`}
                      className="neu-inset px-3 py-2 text-xs font-semibold text-[#F8FAFC] outline-none"
                    >
                      {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                        <option key={r} value={r}>
                          Role: {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePendingAction(u, 'APPROVE')}
                      className="btn-silver-neu-3d min-h-[40px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Terima &amp; Aktifkan</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePendingAction(u, 'REJECT')}
                      className="btn-neu min-h-[40px] px-3.5 py-2 text-xs font-bold text-[#EF4444] flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </BentoCard>

      {/* 3. Tabel Daftar Pengguna (Termasuk Akun Demo Termigrasi) */}
      <BentoCard className="silver-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#CBD5E1] shrink-0" />
              <div>
                <h3 className="text-base font-bold text-[#F8FAFC]">
                  Daftar Pengguna Sistem ({managedUsers.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Seluruh akun operasional, 30 karyawan lapangan &amp; akun demo dapat diedit peran dan status aktifnya secara dinamis
                </p>
              </div>
            </div>
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Cari nama / email / peran..."
              aria-label="Cari pengguna sistem"
              className="neu-inset px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 outline-none w-full sm:w-64"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                  <th className="py-3.5 pr-4">Nama Lengkap</th>
                  <th className="py-3.5 px-4">Username / Email Login</th>
                  <th className="py-3.5 px-4">Password</th>
                  <th className="py-3.5 px-4">Jabatan / Role</th>
                  <th className="py-3.5 px-4">Status Akun</th>
                  <th className="py-3.5 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/15 text-xs">
                {managedUsers.map((u) => {
                  const isPassVisible = Boolean(visiblePasswords[u.id]);
                  const passValue = u.password_plain || 'Smsi2026!';
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-3.5 pr-4 font-bold text-[#F8FAFC] whitespace-nowrap">
                        {u.nama_lengkap}
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-[#F8FAFC] whitespace-nowrap">
                        {u.email}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 neu-inset px-2.5 py-1 rounded-lg">
                          <span className="font-mono-num text-[11px] text-[#F8FAFC] select-all">
                            {isPassVisible ? passValue : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setVisiblePasswords((prev) => ({
                                ...prev,
                                [u.id]: !prev[u.id],
                              }))
                            }
                            aria-label={isPassVisible ? `Sembunyikan password ${u.nama_lengkap}` : `Lihat password ${u.nama_lengkap}`}
                            className="text-[#94A3B8] hover:text-[#F8FAFC] p-0.5 cursor-pointer"
                          >
                            {isPassVisible ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-bold text-[#CBD5E1]">{ROLE_LABELS[u.role]}</p>
                        <p className="text-[11px] text-[#94A3B8]">{u.jabatan}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            u.status_akun === 'Aktif'
                              ? 'text-[#22C55E]'
                              : u.status_akun === 'Ditolak'
                                ? 'text-[#EF4444]'
                                : 'text-[#94A3B8]'
                          }`}
                        >
                          {u.status_akun}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u);
                              setEditNama(u.nama_lengkap);
                              setEditEmail(u.email);
                              setEditPassword(u.password_plain || '');
                              setShowEditPassword(false);
                              setEditJabatan(u.jabatan);
                              setEditRole(u.role);
                              setEditStatus(u.status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif');
                            }}
                            className="btn-neu px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#CBD5E1]" />
                            <span>Edit</span>
                          </button>
                          {u.id !== currentUserId && u.status_akun !== 'Ditolak' && (
                            <button
                              type="button"
                              onClick={() => handleToggleQuickStatus(u)}
                              className={`btn-neu px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                                u.status_akun === 'Aktif'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#22C55E]'
                              }`}
                            >
                              {u.status_akun === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          )}
                          {u.id !== currentUserId && (
                            <button
                              type="button"
                              onClick={() => setDeletingUser(u)}
                              className="btn-neu px-2.5 py-1.5 text-xs font-bold text-[#EF4444] inline-flex items-center gap-1 cursor-pointer"
                              aria-label={`Hapus akun ${u.nama_lengkap}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </BentoCard>

      {/* 4. Matriks Pengaturan Hak Akses RBAC Dinamis */}
      <BentoCard className="silver-frame-3d">
        <div className="neu-surface p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                Matriks Pengaturan Hak Akses RBAC Dinamis
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Centang modul yang boleh diakses setiap peran, lalu klik Simpan untuk memperbarui menu secara real-time
              </p>
            </div>
            <button
              type="button"
              disabled={savingRbac}
              onClick={handleSaveRbac}
              className="btn-silver-neu-3d min-h-[44px] px-5 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              {savingRbac ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Save className="w-4 h-4 shrink-0" />}
              <span>Simpan Konfigurasi RBAC</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-400/20 text-[11px] font-bold text-[#94A3B8]">
                  <th className="py-3.5 pr-4">Modul Aplikasi</th>
                  {OPERATIONAL_ROLES.map((r) => (
                    <th key={r} className="py-3.5 px-3 text-center whitespace-nowrap">
                      {r === 'direktur_utama' ? 'DirUt (Adib)' : ROLE_LABELS[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/15 text-xs">
                {OPERATIONAL_MODULES.map((mod) => (
                  <tr key={mod} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-3.5 pr-4 font-bold text-[#F8FAFC] whitespace-nowrap">
                      {MODULE_LABELS[mod]}
                    </td>
                    {OPERATIONAL_ROLES.map((r) => {
                      const checked = (rbacMatrix[r] || []).includes(mod);
                      return (
                        <td key={`${r}-${mod}`} className="py-3.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => toggleMatrixPermission(r, mod)}
                            aria-label={`Akses ${MODULE_LABELS[mod]} untuk ${ROLE_LABELS[r]}`}
                            aria-pressed={checked}
                            className={`w-8 h-8 rounded-xl inline-flex items-center justify-center transition-all cursor-pointer ${
                              checked
                                ? 'btn-silver-neu-3d'
                                : 'neu-inset text-transparent hover:text-slate-400'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </BentoCard>

      {/* Modal Edit Pengguna, Username/Email & Ubah Password */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setEditingUser(null)}
        >
          <div className="w-full max-w-md silver-frame-3d" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveEditUser} className="neu-surface p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#F8FAFC]">
                  Edit Akun, Username &amp; Password
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="btn-neu p-2 cursor-pointer"
                  aria-label="Tutup modal edit"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#94A3B8]">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={editNama}
                    onChange={(e) => setEditNama(e.target.value)}
                    className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#94A3B8]">
                    Username / Email Login
                  </label>
                  <input
                    type="text"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="username atau nama@ptsmsi.co.id"
                    className="w-full neu-inset px-3.5 py-2.5 text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#94A3B8]">
                    Password Baru (kosongkan jika tetap)
                  </label>
                  <div className="neu-inset flex items-center gap-2 px-3.5 py-2">
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      minLength={4}
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Masukkan password baru (min. 4 karakter)"
                      className="w-full bg-transparent text-sm font-mono-num text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((s) => !s)}
                      className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 cursor-pointer"
                      aria-label="Lihat password edit"
                    >
                      {showEditPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#94A3B8]">Jabatan</label>
                  <input
                    type="text"
                    required
                    value={editJabatan}
                    onChange={(e) => setEditJabatan(e.target.value)}
                    className="w-full neu-inset px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Role RBAC</label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                      className="w-full neu-inset px-3 py-2.5 text-xs font-semibold text-[#F8FAFC] outline-none"
                    >
                      {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#94A3B8]">Status Akun</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as 'Aktif' | 'Nonaktif')}
                      disabled={editingUser.id === currentUserId}
                      className="w-full neu-inset px-3 py-2.5 text-xs font-semibold text-[#F8FAFC] outline-none"
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Nonaktif">Nonaktif</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-silver-neu-3d px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Akun Pengguna */}
      {deletingUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setDeletingUser(null)}
        >
          <div className="w-full max-w-sm silver-frame-3d" onClick={(e) => e.stopPropagation()}>
            <div className="neu-surface p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EF4444]/20 border border-[#EF4444]/40 text-[#EF4444] flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">Hapus Akun Pengguna?</h3>
                  <p className="text-xs text-[#94A3B8]">Tindakan ini tidak dapat dibatalkan.</p>
                </div>
              </div>

              <div className="neu-inset p-3.5 space-y-1 text-xs">
                <p className="font-bold text-[#F8FAFC]">{deletingUser.nama_lengkap}</p>
                <p className="font-mono-num text-[#94A3B8]">{deletingUser.email}</p>
                <p className="font-semibold text-[#CBD5E1]">{ROLE_LABELS[deletingUser.role]}</p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeletingUser(null)}
                  className="btn-neu px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDeleteUser}
                  className="btn-silver-neu-3d px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Ya, Hapus Akun</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
