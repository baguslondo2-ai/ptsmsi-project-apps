import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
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
import { COMPANY_LOGO_URL } from '../utils/format';
import { ThemeToggleButton } from './ThemeToggleButton';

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
  const prefersReducedMotion = useReducedMotion();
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
  const [logoFailed, setLogoFailed] = useState(false);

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
      if (!isSupabaseConfigured && supabase && cleanEmail.includes('@')) {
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
    <div className="min-h-screen bg-architectural-canvas text-[#0F172A] dark:text-[#F8FAFC] flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-3xl maroon-frame-3d"
      >
        <div className="neu-surface p-5 sm:p-7 space-y-6">
          {/* Banner Header Merah Maroon 3D + Logo Resmi PT SMSI + Tombol Lampu */}
          <div className="maroon-banner-3d px-5 py-5 sm:px-6 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-center sm:text-left relative">
            <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
              <div
                className="bg-[#F8FAFC] p-2.5 rounded-2xl border border-[#CBD5E1] shrink-0 flex items-center justify-center"
                style={{ boxShadow: '0 8px 18px -4px rgba(15, 23, 42, 0.35)' }}
              >
                {logoFailed ? (
                  <div className="h-16 w-16 rounded-xl bg-[#8B0000] text-white font-display font-extrabold text-lg flex items-center justify-center">
                    SMSI
                  </div>
                ) : (
                  <img
                    src={COMPANY_LOGO_URL}
                    alt="Logo Resmi PT SMSI"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="h-16 w-16 object-contain select-none"
                  />
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  PT SMSI · Sarana Mandiri Solusi Indonesia
                </p>
                <h1 className="font-display text-lg sm:text-xl md:text-[22px] font-extrabold text-white tracking-tight leading-snug text-balance">
                  Sistem Manajemen Keuangan &amp; Operasional Vendor PLN
                </h1>
                <p className="text-xs text-red-100/90 font-medium">
                  Portal terintegrasi arus kas multi-rekening, material, armada, payroll &amp; absensi GPS
                </p>
              </div>
            </div>

            <div className="self-center sm:self-start shrink-0">
              <ThemeToggleButton />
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
              className={`min-h-[42px] text-xs font-bold rounded-xl cursor-pointer transition-all ${
                authMode === 'login'
                  ? 'btn-maroon-3d'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
              className={`min-h-[42px] text-xs font-bold rounded-xl cursor-pointer transition-all ${
                authMode === 'register'
                  ? 'btn-maroon-3d'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Daftar Akun Baru
            </button>
          </div>

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Username / Email Pengguna
                  </label>
                  <div className="neu-inset flex items-center gap-2.5 px-3.5 py-2.5">
                    <Mail className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                    <input
                      type="text"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="username atau nama@ptsmsi.co.id"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Password</label>
                  <div className="neu-inset flex items-center gap-2.5 px-3.5 py-2.5">
                    <Lock className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="text-slate-500 dark:text-slate-400 hover:text-[#8B0000] dark:hover:text-rose-300 p-1 cursor-pointer"
                      aria-label="Tampilkan password"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <div className="text-xs font-semibold text-red-800 dark:text-rose-200 bg-red-50 dark:bg-rose-950/60 rounded-xl px-3.5 py-2.5 border border-red-200 dark:border-rose-500/40">
                  {error}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <motion.button
                  type="submit"
                  disabled={loading || demoLoadingRole !== null}
                  whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                  transition={{ duration: 0.16 }}
                  className="sm:flex-1 min-h-[46px] px-6 btn-maroon-3d font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{loading ? 'Memverifikasi...' : 'Masuk ke Sistem'}</span>
                </motion.button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setError(null);
                  }}
                  className="text-xs font-bold text-[#8B0000] dark:text-rose-400 hover:underline cursor-pointer text-center sm:text-right px-2"
                >
                  Daftar Akun Baru
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="neu-inset p-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Pendaftaran mandiri akan masuk ke antrean persetujuan{' '}
                <span className="font-bold text-[#8B0000] dark:text-rose-400">Admin Aplikasi</span>. Anda dapat login
                setelah akun diaktifkan.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Nama Lengkap</label>
                  <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                    <User className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                    <input
                      type="text"
                      required
                      value={regNama}
                      onChange={(e) => setRegNama(e.target.value)}
                      placeholder="Nama lengkap staf"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Jabatan yang Diajukan
                  </label>
                  <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                    <Briefcase className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                    <input
                      type="text"
                      required
                      value={regJabatan}
                      onChange={(e) => setRegJabatan(e.target.value)}
                      placeholder="Contoh: Supervisor Area Serpong"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Email</label>
                  <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                    <Mail className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="staf@ptsmsi.co.id"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Password (min. 6 karakter)
                  </label>
                  <div className="neu-inset flex items-center gap-2 px-3 py-2.5">
                    <Lock className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <div className="text-xs font-semibold text-red-800 dark:text-rose-200 bg-red-50 dark:bg-rose-950/60 rounded-xl px-3.5 py-2.5 border border-red-200 dark:border-rose-500/40">
                  {error}
                </div>
              )}

              {regSuccess && (
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl px-3.5 py-3 border border-emerald-200 dark:border-emerald-500/40 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regSuccess}</span>
                </div>
              )}

              <motion.button
                type="submit"
                disabled={loading}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                transition={{ duration: 0.16 }}
                className="w-full min-h-[46px] btn-maroon-3d font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{loading ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran Akun'}</span>
              </motion.button>
            </form>
          )}

          {/* Daftar Tombol Demo Quick-Login Sejajar Presisi */}
          <div className="pt-4 border-t border-slate-200 dark:border-rose-900/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Briefcase className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                <span>Demo Quick-Login (1-Klik Masuk)</span>
              </div>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">7 Peran RBAC</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DEMO_ROLES.map((item) => {
                const Icon = item.icon;
                const isBusy = demoLoadingRole === item.role;
                return (
                  <motion.button
                    key={item.role}
                    type="button"
                    disabled={loading || demoLoadingRole !== null}
                    onClick={() => handleDemoLogin(item.role)}
                    whileHover={
                      prefersReducedMotion
                        ? undefined
                        : { y: -1.5, transition: { duration: 0.15 } }
                    }
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                    className="btn-neu min-h-[54px] px-3.5 py-2.5 text-left flex items-center gap-3 cursor-pointer disabled:opacity-50"
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
                      style={{
                        background: 'linear-gradient(145deg, #C50337 0%, #6E0220 100%)',
                        boxShadow: '0 4px 10px -3px rgba(15, 23, 42, 0.45)',
                      }}
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-slate-50 truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-300 truncate">{item.subtitle}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
