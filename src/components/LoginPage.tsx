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
    <div className="min-h-screen bg-architectural-canvas text-[#F8FAFC] flex flex-col items-center justify-center p-3 sm:p-6 lg:p-8">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-3xl silver-frame-3d"
      >
        <div className="rounded-[20.5px] overflow-hidden bg-[#090A0D] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.92)]">
          {/* 1. HEADER ATAS MELENGKUNG: OBSIDIAN METALIK + KILAU SILVER */}
          <div
            className="relative px-6 pt-6 pb-14 sm:px-9 sm:pt-8 sm:pb-16 text-white overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #16181E 0%, #090A0D 55%, #050507 100%)',
            }}
          >
            {/* Aksen Geometri Halus Silver Metalik */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full opacity-25"
              style={{
                background: 'radial-gradient(circle, rgba(226,232,240,0.28) 0%, transparent 70%)',
              }}
            />

            {/* Baris Atas: Logo Resmi & Identitas PT Sentosa Makmur Sejahtera Indonesia */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div
                  className="p-2 rounded-2xl border border-slate-200/45 shrink-0 flex items-center justify-center"
                  style={{
                    background: 'radial-gradient(circle at 50% 45%, #1E222D 0%, #090A0D 78%)',
                    boxShadow: '0 12px 24px -6px rgba(0, 0, 0, 0.85), inset 0 1px 1px rgba(255,255,255,0.28)',
                  }}
                >
                  {logoFailed ? (
                    <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-[#050507] text-white font-display font-extrabold text-base flex items-center justify-center">
                      SMSI
                    </div>
                  ) : (
                    <img
                      src={COMPANY_LOGO_URL}
                      alt={`Logo Resmi ${COMPANY_FULL_NAME}`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-12 w-12 sm:h-14 sm:w-14 object-contain select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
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
                  <p className="text-[11px] sm:text-xs text-slate-300 font-medium leading-snug">
                    Sistem Manajemen Keuangan &amp; Operasional Vendor Jaringan PLN
                  </p>
                </motion.div>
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
                  <p className="text-xs sm:text-sm text-slate-300 font-medium">
                    {headerSubGreeting}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Tab Switcher 3 Tampilan */}
              <div
                className="inline-flex items-center gap-1 p-1 rounded-full border border-slate-400/35 self-start sm:self-end shrink-0"
                style={{ background: 'rgba(8, 8, 10, 0.72)' }}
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
                          ? 'bg-gradient-to-br from-[#FFFFFF] to-[#CBD5E1] text-[#050507] shadow-md'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. BADAN FORM MELENGKUNG KE ATAS: OBSIDIAN GELAP + BINGKAI SILVER */}
          <div className="relative z-10 -mt-8 rounded-t-[36px] bg-gradient-to-b from-[#16181E] via-[#090A0D] to-[#12141A] px-6 pt-7 pb-7 sm:px-9 sm:pt-8 sm:pb-8 border-t border-slate-200/25 shadow-[0_-10px_28px_rgba(0,0,0,0.65)] space-y-6">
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
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                      Portal Korporat PT SMSI
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#F8FAFC] leading-snug text-balance">
                      Kendali Arus Kas, Proyek PLN, Gudang Material, Armada &amp; Absensi GPS dalam Satu Ruang Kerja
                    </h3>
                    <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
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
                      className="btn-silver-neu-3d !rounded-full min-h-[50px] px-6 font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>SIGN IN</span>
                      <ArrowRight className="w-4 h-4 shrink-0 text-[#050507]" />
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={() => switchMode('register')}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.01, y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                      transition={{ duration: 0.16 }}
                      className="btn-neu !rounded-full min-h-[50px] px-6 font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-[#F8FAFC] shrink-0" />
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
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]"
                      >
                        Email / Username
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-500/40 focus-within:border-slate-200 pb-2 pt-1 transition-colors">
                        <Mail className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <input
                          id="login-email"
                          type="text"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="username atau nama@ptsmsi.co.id"
                          className="w-full bg-transparent text-sm font-medium text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Input Ramping Bergaris Bawah: Password + Eye Toggle */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]"
                      >
                        Password
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-500/40 focus-within:border-slate-200 pb-2 pt-1 transition-colors">
                        <Lock className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan password"
                          className="w-full bg-transparent text-sm font-medium text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="text-[#94A3B8] hover:text-white p-1 cursor-pointer transition-colors"
                          aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <div className="text-xs font-semibold text-[#EF4444] bg-[#EF4444]/15 rounded-xl px-4 py-3 border border-[#EF4444]/35">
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
                      className="w-full min-h-[50px] px-6 btn-silver-neu-3d !rounded-full font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#050507]" />
                      ) : (
                        <KeyRound className="w-4 h-4 text-[#050507]" />
                      )}
                      <span>{loading ? 'Memverifikasi...' : 'SIGN IN'}</span>
                    </motion.button>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => switchMode('register')}
                        className="text-xs font-bold text-[#94A3B8] hover:text-white cursor-pointer transition-colors"
                      >
                        Belum punya akun?{' '}
                        <span className="text-white underline underline-offset-4">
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
                  <div className="neu-inset p-3.5 text-xs text-[#94A3B8] leading-relaxed">
                    Pendaftaran mandiri akan dikirim ke antrean persetujuan{' '}
                    <span className="font-bold text-[#F8FAFC]">Admin Aplikasi</span>. Akun langsung dapat digunakan setelah diaktifkan.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                        Nama Lengkap
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-500/40 focus-within:border-slate-200 pb-2 pt-1 transition-colors">
                        <User className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <input
                          type="text"
                          required
                          value={regNama}
                          onChange={(e) => setRegNama(e.target.value)}
                          placeholder="Nama lengkap staf"
                          className="w-full bg-transparent text-sm font-medium text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                        Jabatan yang Diajukan
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-500/40 focus-within:border-slate-200 pb-2 pt-1 transition-colors">
                        <Briefcase className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <input
                          type="text"
                          required
                          value={regJabatan}
                          onChange={(e) => setRegJabatan(e.target.value)}
                          placeholder="Contoh: Supervisor Area Serpong"
                          className="w-full bg-transparent text-sm font-medium text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                        Email
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-500/40 focus-within:border-slate-200 pb-2 pt-1 transition-colors">
                        <Mail className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="staf@ptsmsi.co.id"
                          className="w-full bg-transparent text-sm font-medium text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                        Password (min. 6 karakter)
                      </label>
                      <div className="flex items-center gap-2.5 border-b-2 border-slate-500/40 focus-within:border-slate-200 pb-2 pt-1 transition-colors">
                        <Lock className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full bg-transparent text-sm font-medium text-[#F8FAFC] placeholder:text-slate-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((s) => !s)}
                          className="text-[#94A3B8] hover:text-white p-1 cursor-pointer transition-colors"
                          aria-label={showRegPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <div className="text-xs font-semibold text-[#EF4444] bg-[#EF4444]/15 rounded-xl px-4 py-3 border border-[#EF4444]/35">
                      {error}
                    </div>
                  )}

                  {regSuccess && (
                    <div className="text-xs font-semibold text-[#22C55E] bg-[#22C55E]/15 rounded-xl px-4 py-3 border border-[#22C55E]/35 flex items-start gap-2">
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
                      className="w-full min-h-[50px] btn-silver-neu-3d !rounded-full font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#050507]" />
                      ) : (
                        <UserPlus className="w-4 h-4 text-[#050507]" />
                      )}
                      <span>{loading ? 'Mengirim Pendaftaran...' : 'CREATE ACCOUNT'}</span>
                    </motion.button>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="text-xs font-bold text-[#94A3B8] hover:text-white cursor-pointer transition-colors"
                      >
                        Sudah memiliki akun?{' '}
                        <span className="text-white underline underline-offset-4">
                          Kembali ke Sign In
                        </span>
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Pilihan Demo Quick-Login (1-Klik Masuk) Tertata Rapi */}
            <div className="pt-5 border-t border-slate-400/20 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#F8FAFC]">
                  <Briefcase className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  <span>Demo Quick-Login (1-Klik Masuk)</span>
                </div>
                <span className="text-[11px] font-bold text-[#94A3B8]">7 Peran RBAC</span>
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
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white border border-slate-400/35"
                        style={{
                          background: 'linear-gradient(145deg, #1E222D 0%, #050507 100%)',
                          boxShadow: '0 4px 10px -3px rgba(0, 0, 0, 0.7)',
                        }}
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#F8FAFC] truncate">{item.title}</p>
                        <p className="text-[11px] text-[#94A3B8] truncate">{item.subtitle}</p>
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
