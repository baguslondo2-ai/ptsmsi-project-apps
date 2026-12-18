import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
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
import { preloadSupabaseProfiles } from '../lib/supabaseData';
import {
  ROLE_LABELS,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from '../types';
import { COMPANY_FULL_NAME, COMPANY_LOGO_URL } from '../utils/format';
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

type AuthViewMode = 'welcome' | 'login' | 'register';

const VIEW_CONTENT_TRANSITION = {
  duration: 0.38,
  ease: [0.22, 1, 0.36, 1] as const,
};

const TEXT_REVEAL_TRANSITION = {
  duration: 0.85,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  const prefersReducedMotion = useReducedMotion();
  const [authMode, setAuthMode] = useState<AuthViewMode>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [regNama, setRegNama] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regJabatan, setRegJabatan] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;
    preloadSupabaseProfiles();

    const onVisible = () => {
      if (document.visibilityState === 'hidden') return;
      preloadSupabaseProfiles();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);

    const channel = client
      .channel('profiles-sync-login')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        preloadSupabaseProfiles();
      })
      .subscribe();

    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      client.removeChannel(channel);
    };
  }, []);

  const switchMode = (next: AuthViewMode) => {
    setAuthMode(next);
    setError(null);
    setRegSuccess(null);
  };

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

  const headerGreeting =
    authMode === 'welcome'
      ? 'Welcome Back!'
      : authMode === 'register'
        ? 'Create Your Account'
        : 'Hello, Sign in!';

  const headerSubGreeting =
    authMode === 'welcome'
      ? 'Portal Terintegrasi Keuangan, Material, Armada & Absensi GPS'
      : authMode === 'register'
        ? 'Pendaftaran mandiri akun staf akan diverifikasi Admin Aplikasi'
        : 'Masuk menggunakan akun operasional PT SMSI atau Demo Quick-Login';

  return (
    <div className="min-h-screen bg-architectural-canvas text-[#0F172A] dark:text-[#F8FAFC] flex flex-col items-center justify-center p-3 sm:p-6 lg:p-8">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-3xl maroon-frame-3d"
      >
        <div className="rounded-[18px] overflow-hidden bg-white dark:bg-[#0B0308] shadow-[0_18px_40px_-10px_rgba(2,6,14,0.45)] transition-colors duration-300">
          {/* 1. HEADER ATAS MELENGKUNG GRADASI CRIMSON NOIR (#C50337 -> #02060E) */}
          <div
            className="relative px-6 pt-6 pb-14 sm:px-9 sm:pt-8 sm:pb-16 text-white overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #C50337 0%, #5B021B 48%, #02060E 100%)',
            }}
          >
            {/* Aksen Geometri Halus Latar Header */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full opacity-25"
              style={{
                background: 'radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 70%)',
              }}
            />

            {/* Baris Atas: Logo Resmi & Identitas PT Sentosa Makmur Sejahtera Indonesia + Tombol Lampu */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div
                  className="bg-[#F8FAFC] p-2 rounded-2xl border border-white/40 shrink-0 flex items-center justify-center"
                  style={{ boxShadow: '0 10px 22px -6px rgba(2, 6, 14, 0.55)' }}
                >
                  {logoFailed ? (
                    <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-[#8B0000] text-white font-display font-extrabold text-base flex items-center justify-center">
                      SMSI
                    </div>
                  ) : (
                    <img
                      src={COMPANY_LOGO_URL}
                      alt={`Logo Resmi ${COMPANY_FULL_NAME}`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-12 w-12 sm:h-14 sm:w-14 object-contain select-none"
                    />
                  )}
                </div>

                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={TEXT_REVEAL_TRANSITION}
                  className="min-w-0 space-y-0.5"
                >
                  <h1 className="font-display text-base sm:text-xl font-extrabold text-white tracking-tight leading-snug text-balance">
                    {COMPANY_FULL_NAME}
                  </h1>
                  <p className="text-[11px] sm:text-xs text-rose-100/90 font-medium leading-snug">
                    Sistem Manajemen Keuangan &amp; Operasional Vendor Jaringan PLN
                  </p>
                </motion.div>
              </div>

              <div className="shrink-0">
                <ThemeToggleButton />
              </div>
            </div>

            {/* Sapaan Utama Dinamis + Navigasi 3 Tampilan (Welcome / Sign In / Create Account) */}
            <div className="relative z-10 mt-6 sm:mt-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={authMode}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={TEXT_REVEAL_TRANSITION}
                  className="space-y-1 min-w-0"
                >
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
                    {headerGreeting}
                  </h2>
                  <p className="text-xs sm:text-sm text-rose-100/85 font-medium">
                    {headerSubGreeting}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Tab Switcher 3 Tampilan */}
              <div
                className="inline-flex items-center gap-1 p-1 rounded-full border border-white/15 self-start sm:self-end shrink-0"
                style={{ background: 'rgba(2, 6, 14, 0.45)' }}
                role="tablist"
                aria-label="Mode Halaman Autentikasi"
              >
                {(
                  [
                    { id: 'welcome', label: 'Welcome' },
                    { id: 'login', label: 'Sign In' },
                    { id: 'register', label: 'Create Account' },
                  ] as const
                ).map((item) => {
                  const active = authMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchMode(item.id)}
                      className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#1F020B] shadow-md'
                          : 'text-rose-100/85 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. BADAN FORM MELENGKUNG KE ATAS (rounded-t-[36px]) */}
          <div className="relative z-10 -mt-8 rounded-t-[36px] bg-gradient-to-b from-[#FFFFFF] to-[#F4F7FB] dark:from-[#12040B] dark:to-[#080206] px-6 pt-7 pb-7 sm:px-9 sm:pt-8 sm:pb-8 border-t border-white/80 dark:border-rose-500/25 transition-colors duration-300 space-y-6">
            <AnimatePresence mode="wait">
              {authMode === 'welcome' && (
                <motion.div
                  key="view-welcome"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={VIEW_CONTENT_TRANSITION}
                  className="space-y-6"
                >
                  <div className="neu-inset p-5 sm:p-6 space-y-3">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400">
                      Portal Korporat PT SMSI
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-50 leading-snug text-balance">
                      Kendali Arus Kas, Proyek PLN, Gudang Material, Armada &amp; Absensi GPS dalam Satu Ruang Kerja
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Silakan masuk dengan akun terdaftar untuk mengakses modul sesuai hak akses RBAC 7 peran Anda, atau ajukan pendaftaran akun staf baru untuk diverifikasi oleh Admin Aplikasi.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <motion.button
                      type="button"
                      onClick={() => switchMode('login')}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                      transition={{ duration: 0.16 }}
                      className="btn-maroon-3d !rounded-full min-h-[50px] px-6 font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>SIGN IN</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={() => switchMode('register')}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                      transition={{ duration: 0.16 }}
                      className="btn-neu !rounded-full min-h-[50px] px-6 font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-[#8B0000] dark:text-rose-400 shrink-0" />
                      <span>CREATE ACCOUNT</span>
                    </motion.button>
                  </div>
                </motion.div>
              )}

              {authMode === 'login' && (
                <motion.form
                  key="view-login"
                  onSubmit={handleLogin}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={VIEW_CONTENT_TRANSITION}
                  className="space-y-5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Input Ramping Bergaris Bawah: Email / Username */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400"
                      >
                        Email / Username
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-300 dark:border-rose-900/60 focus-within:border-[#C50337] dark:focus-within:border-rose-400 pb-2 pt-1 transition-colors">
                        <Mail className="w-4 h-4 text-slate-400 dark:text-rose-300/70 shrink-0" />
                        <input
                          id="login-email"
                          type="text"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="username atau nama@ptsmsi.co.id"
                          className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Input Ramping Bergaris Bawah: Password + Eye Toggle */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400"
                      >
                        Password
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-300 dark:border-rose-900/60 focus-within:border-[#C50337] dark:focus-within:border-rose-400 pb-2 pt-1 transition-colors">
                        <Lock className="w-4 h-4 text-slate-400 dark:text-rose-300/70 shrink-0" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan password"
                          className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="text-slate-400 dark:text-slate-400 hover:text-[#8B0000] dark:hover:text-rose-300 p-1 cursor-pointer transition-colors"
                          aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <div className="text-xs font-semibold text-red-800 dark:text-rose-200 bg-red-50 dark:bg-rose-950/60 rounded-xl px-4 py-3 border border-red-200 dark:border-rose-500/40">
                      {error}
                    </div>
                  )}

                  <div className="space-y-3 pt-1">
                    <motion.button
                      type="submit"
                      disabled={loading || demoLoadingRole !== null}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                      transition={{ duration: 0.16 }}
                      className="w-full min-h-[50px] px-6 btn-maroon-3d !rounded-full font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      <span>{loading ? 'Memverifikasi...' : 'SIGN IN'}</span>
                    </motion.button>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => switchMode('register')}
                        className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#8B0000] dark:hover:text-rose-300 cursor-pointer transition-colors"
                      >
                        Belum punya akun?{' '}
                        <span className="text-[#8B0000] dark:text-rose-400 underline underline-offset-4">
                          Daftar Mandiri
                        </span>
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}

              {authMode === 'register' && (
                <motion.form
                  key="view-register"
                  onSubmit={handleRegister}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={VIEW_CONTENT_TRANSITION}
                  className="space-y-5"
                >
                  <div className="neu-inset p-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Pendaftaran mandiri akan dikirim ke antrean persetujuan{' '}
                    <span className="font-bold text-[#8B0000] dark:text-rose-400">Admin Aplikasi</span>. Akun langsung dapat digunakan setelah diaktifkan.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400">
                        Nama Lengkap
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-300 dark:border-rose-900/60 focus-within:border-[#C50337] dark:focus-within:border-rose-400 pb-2 pt-1 transition-colors">
                        <User className="w-4 h-4 text-slate-400 dark:text-rose-300/70 shrink-0" />
                        <input
                          type="text"
                          required
                          value={regNama}
                          onChange={(e) => setRegNama(e.target.value)}
                          placeholder="Nama lengkap staf"
                          className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400">
                        Jabatan yang Diajukan
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-300 dark:border-rose-900/60 focus-within:border-[#C50337] dark:focus-within:border-rose-400 pb-2 pt-1 transition-colors">
                        <Briefcase className="w-4 h-4 text-slate-400 dark:text-rose-300/70 shrink-0" />
                        <input
                          type="text"
                          required
                          value={regJabatan}
                          onChange={(e) => setRegJabatan(e.target.value)}
                          placeholder="Contoh: Supervisor Area Serpong"
                          className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400">
                        Email
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-300 dark:border-rose-900/60 focus-within:border-[#C50337] dark:focus-within:border-rose-400 pb-2 pt-1 transition-colors">
                        <Mail className="w-4 h-4 text-slate-400 dark:text-rose-300/70 shrink-0" />
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="staf@ptsmsi.co.id"
                          className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#8B0000] dark:text-rose-400">
                        Password (min. 6 karakter)
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-300 dark:border-rose-900/60 focus-within:border-[#C50337] dark:focus-within:border-rose-400 pb-2 pt-1 transition-colors">
                        <Lock className="w-4 h-4 text-slate-400 dark:text-rose-300/70 shrink-0" />
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((s) => !s)}
                          className="text-slate-400 dark:text-slate-400 hover:text-[#8B0000] dark:hover:text-rose-300 p-1 cursor-pointer transition-colors"
                          aria-label={showRegPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <div className="text-xs font-semibold text-red-800 dark:text-rose-200 bg-red-50 dark:bg-rose-950/60 rounded-xl px-4 py-3 border border-red-200 dark:border-rose-500/40">
                      {error}
                    </div>
                  )}

                  {regSuccess && (
                    <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl px-4 py-3 border border-emerald-200 dark:border-emerald-500/40 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{regSuccess}</span>
                    </div>
                  )}

                  <div className="space-y-3 pt-1">
                    <motion.button
                      type="submit"
                      disabled={loading}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                      transition={{ duration: 0.16 }}
                      className="w-full min-h-[50px] btn-maroon-3d !rounded-full font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )}
                      <span>{loading ? 'Mengirim Pendaftaran...' : 'CREATE ACCOUNT'}</span>
                    </motion.button>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#8B0000] dark:hover:text-rose-300 cursor-pointer transition-colors"
                      >
                        Sudah memiliki akun?{' '}
                        <span className="text-[#8B0000] dark:text-rose-400 underline underline-offset-4">
                          Kembali ke Sign In
                        </span>
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Pilihan Demo Quick-Login (1-Klik Masuk) Tertata Rapi */}
            <div className="pt-5 border-t border-slate-200 dark:border-rose-900/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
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
        </div>
      </motion.div>
    </div>
  );
};
