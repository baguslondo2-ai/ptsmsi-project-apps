import React, { useState } from 'react';
import {
  Briefcase,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  HardHat,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  PackageCheck,
  Shield,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getLocalRbac } from '../lib/localUsersDb';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ROLE_LABELS,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from '../types';
import { CompanyLogo } from './CompanyLogo';

interface LoginPageProps {
  onAuthenticated: (
    token: string,
    user: UserProfile,
    rolePermissions?: Record<UserRole, ModuleId[]>
  ) => void;
}

interface DemoRoleOption {
  role: UserRole;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DEMO_ROLES: DemoRoleOption[] = [
  {
    role: 'direktur',
    title: 'Adib Setiawan (Direktur)',
    subtitle: 'Executive Dashboard, Approval & Audit',
    icon: ShieldCheck,
  },
  {
    role: 'admin_keuangan',
    title: ROLE_LABELS.admin_keuangan,
    subtitle: 'Arus Kas, Bayar Pengeluaran & Piutang',
    icon: Calculator,
  },
  {
    role: 'supervisor',
    title: ROLE_LABELS.supervisor,
    subtitle: 'Input Nota, Makan/BBM & Material',
    icon: HardHat,
  },
  {
    role: 'staff_gudang',
    title: ROLE_LABELS.staff_gudang,
    subtitle: 'Stok Material Beli / Pakai / Jual Sisa',
    icon: PackageCheck,
  },
  {
    role: 'hrd',
    title: ROLE_LABELS.hrd,
    subtitle: 'Master Karyawan & Rekap Payroll',
    icon: Users,
  },
  {
    role: 'karyawan',
    title: ROLE_LABELS.karyawan,
    subtitle: 'Absensi GPS, Kinerja & Slip Gaji',
    icon: UserCheck,
  },
  {
    role: 'admin_aplikasi',
    title: 'Admin Aplikasi (Super Admin)',
    subtitle: 'Kelola Pengguna, Absensi & RBAC',
    icon: Shield,
  },
];

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [regNama, setRegNama] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regJabatan, setRegJabatan] = useState('');
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        user: UserProfile;
        role_permissions?: Record<UserRole, ModuleId[]>;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      onAuthenticated(res.token, res.user, res.role_permissions);
    } catch (err) {
      const cleanEmail = email.trim().toLowerCase();
      if (isSupabaseConfigured && supabase && cleanEmail.includes('@')) {
        try {
          const { data, error: sbErr } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          if (!sbErr && data.user) {
            const fallbackUser: UserProfile = {
              id: data.user.id,
              email: data.user.email || cleanEmail,
              nama_lengkap:
                (data.user.user_metadata?.nama_lengkap as string) ||
                cleanEmail.split('@')[0] ||
                'Pengguna PT SMSI',
              role: (data.user.user_metadata?.role as UserRole) || 'supervisor',
              jabatan: (data.user.user_metadata?.jabatan as string) || 'Staf Operasional',
              status_akun: 'Aktif',
              created_at: data.user.created_at || new Date().toISOString(),
            };
            onAuthenticated(
              data.session?.access_token || `spa-session:${fallbackUser.id}:${fallbackUser.role}`,
              fallbackUser,
              getLocalRbac()
            );
            return;
          }
        } catch {
          // Abaikan jika Supabase Auth tidak cocok, tampilkan error login asli
        }
      }
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRegSuccess(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/register', {
        method: 'POST',
        body: {
          nama_lengkap: regNama,
          email: regEmail,
          password: regPassword,
          jabatan_diajukan: regJabatan,
        },
      });
      setRegSuccess(res.message);
      setRegNama('');
      setRegEmail('');
      setRegPassword('');
      setRegJabatan('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setError(null);
    setDemoLoadingRole(role);
    try {
      const res = await apiFetch<{
        token: string;
        user: UserProfile;
        role_permissions?: Record<UserRole, ModuleId[]>;
      }>('/api/auth/demo', {
        method: 'POST',
        body: { role },
      });
      onAuthenticated(res.token, res.user, res.role_permissions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#ECEFF4] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl maroon-frame-3d">
        <div className="neu-surface p-5 sm:p-7 space-y-6">
          <div className="maroon-banner-3d p-5 sm:p-6 flex flex-col items-center text-center space-y-3">
            <div className="bg-[#F4F6FA] p-2.5 rounded-2xl shadow-[0_10px_20px_-4px_rgba(15,23,42,0.38)] border border-slate-900/20">
              <CompanyLogo size="lg" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight text-balance">
                PT SMSI — Sistem Manajemen Keuangan &amp; Operasional
              </h1>
              <p className="text-xs sm:text-sm text-red-100/90 font-medium">
                Vendor Jaringan PLN · Portal Terintegrasi &amp; Kontrol Akses RBAC
              </p>
            </div>
          </div>

        {/* Toggle Masuk Akun / Daftar Akun Baru */}
        <div className="neu-inset p-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setError(null);
              setRegSuccess(null);
            }}
            className={`min-h-[40px] text-xs font-bold rounded-xl cursor-pointer transition-all ${
              authMode === 'login' ? 'btn-maroon-3d' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Masuk Akun
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setError(null);
              setRegSuccess(null);
            }}
            className={`min-h-[40px] text-xs font-bold rounded-xl cursor-pointer transition-all ${
              authMode === 'register' ? 'btn-maroon-3d' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Akun Baru
          </button>
        </div>

        {authMode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Username / Email Pengguna
              </label>
              <div className="neu-inset flex items-center gap-2.5 px-3.5 py-2.5">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="username atau nama@ptsmsi.co.id"
                  className="w-full bg-transparent text-sm text-slate-900 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <div className="neu-inset flex items-center gap-2.5 px-3.5 py-2.5">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full bg-transparent text-sm text-slate-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  aria-label="Tampilkan password"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-xs font-semibold text-red-700 bg-red-50/70 rounded-xl px-3.5 py-2.5 border border-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || demoLoadingRole !== null}
              className="w-full min-h-[48px] btn-maroon-3d font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              <span>{loading ? 'Memverifikasi...' : 'Masuk ke Sistem'}</span>
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setError(null);
                }}
                className="text-xs font-semibold text-[#8B0000] hover:underline cursor-pointer"
              >
                Karyawan / Staf baru? Daftar Akun Baru di sini
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="neu-inset p-3 text-xs text-slate-600 leading-relaxed">
              Pendaftaran mandiri akan masuk ke antrean persetujuan{' '}
              <span className="font-bold text-[#8B0000]">Admin Aplikasi</span>. Anda dapat login
              setelah akun diaktifkan.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Nama Lengkap</label>
                <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                  <User className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    required
                    value={regNama}
                    onChange={(e) => setRegNama(e.target.value)}
                    placeholder="Nama lengkap staf"
                    className="w-full bg-transparent text-sm outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Jabatan yang Diajukan
                </label>
                <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                  <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    required
                    value={regJabatan}
                    onChange={(e) => setRegJabatan(e.target.value)}
                    placeholder="Contoh: Supervisor Area Serpong"
                    className="w-full bg-transparent text-sm outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Email</label>
                <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="staf@ptsmsi.co.id"
                    className="w-full bg-transparent text-sm outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Password (min. 6 karakter)
                </label>
                <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full bg-transparent text-sm outline-none"
                  />
                </div>
              </div>
            </div>

            {error && (
              <div className="text-xs font-semibold text-red-700 bg-red-50/70 rounded-xl px-3.5 py-2.5 border border-red-200">
                {error}
              </div>
            )}

            {regSuccess && (
              <div className="text-xs font-semibold text-emerald-800 bg-emerald-50/80 rounded-xl px-3.5 py-3 border border-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{regSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] btn-maroon-3d font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>{loading ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran Akun'}</span>
            </button>
          </form>
        )}

        {/* 6 Tombol Demo Quick-Login (1-Klik Masuk) */}
        <div className="pt-4 border-t border-slate-300/70 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Briefcase className="w-4 h-4 text-[#8B0000]" />
              <span>Demo Quick-Login (1-Klik Masuk)</span>
            </div>
            <span className="text-[11px] text-slate-500">7 Peran RBAC</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DEMO_ROLES.map((item) => {
              const Icon = item.icon;
              const isBusy = demoLoadingRole === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  disabled={loading || demoLoadingRole !== null}
                  onClick={() => handleDemoLogin(item.role)}
                  className="btn-neu min-h-[52px] px-3.5 py-2.5 text-left flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#8B0000]/10 text-[#8B0000] flex items-center justify-center shrink-0">
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-500 font-medium">
        PT SMSI · Kontraktor &amp; Vendor Jaringan Distribusi PLN
      </p>
    </div>
  );
};
