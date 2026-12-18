import React, { useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  Briefcase,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  HardHat,
  KeyRound,
  Lightbulb,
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
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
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
  heroRevealReady?: boolean;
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

const ROBOT_LOCAL_SRC = '/assets/aistudio/Robot_Futuristik_dengan_Logo_SMSI_a112246c.png';
const ROBOT_CDN_SRC =
  'https://cdn.phototourl.com/anon/2026-12-18-1b3c97f0-c35e-4a88-84e5-3eaa0adb8af8.png';

interface MarqueeRowConfig {
  id: number;
  label: string;
  direction: 'left' | 'right';
  durationSec: number;
  opacity: number;
  repeats: number;
}

const MARQUEE_ROWS: MarqueeRowConfig[] = [
  { id: 1, label: 'PT SMSI', direction: 'left', durationSec: 34, opacity: 0.78, repeats: 6 },
  { id: 2, label: 'SENTOSA MAKMUR SEJAHTERA INDONESIA', direction: 'right', durationSec: 44, opacity: 0.88, repeats: 2 },
  { id: 3, label: 'PT SMSI', direction: 'left', durationSec: 30, opacity: 0.96, repeats: 6 },
  { id: 4, label: 'SENTOSA MAKMUR SEJAHTERA INDONESIA', direction: 'right', durationSec: 38, opacity: 0.86, repeats: 2 },
  { id: 5, label: 'PT SMSI', direction: 'left', durationSec: 36, opacity: 1, repeats: 6 },
  { id: 6, label: 'SENTOSA MAKMUR SEJAHTERA INDONESIA', direction: 'right', durationSec: 42, opacity: 0.94, repeats: 2 },
  { id: 7, label: 'PT SMSI', direction: 'left', durationSec: 31, opacity: 0.96, repeats: 6 },
  { id: 8, label: 'SENTOSA MAKMUR SEJAHTERA INDONESIA', direction: 'right', durationSec: 46, opacity: 0.86, repeats: 2 },
  { id: 9, label: 'PT SMSI', direction: 'left', durationSec: 35, opacity: 0.88, repeats: 6 },
  { id: 10, label: 'SENTOSA MAKMUR SEJAHTERA INDONESIA', direction: 'right', durationSec: 40, opacity: 0.78, repeats: 2 },
];

type ActiveModal = null | 'login' | 'register' | 'demo';

const MODAL_TRANSITION = {
  duration: 0.28,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const LoginPage: React.FC<LoginPageProps> = ({
  onAuthenticated,
  heroRevealReady = true,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { isDark, toggleTheme } = useTheme();
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const [robotSrc, setRobotSrc] = useState(ROBOT_LOCAL_SRC);
  const [robotFailed, setRobotFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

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

  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  const openModal = (modal: ActiveModal) => {
    setActiveModal(modal);
    setError(null);
    setRegSuccess(null);
  };

  const handleRobotError = () => {
    if (robotSrc !== ROBOT_CDN_SRC) {
      setRobotSrc(ROBOT_CDN_SRC);
    } else {
      setRobotFailed(true);
    }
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

  const labelTone = isDark ? 'text-[#F8FAFC]' : 'text-[#050507]';
  const mutedTone = isDark ? 'text-[#94A3B8]' : 'text-slate-600';
  const inputTone = isDark
    ? 'text-[#F8FAFC] placeholder:text-slate-500'
    : 'text-[#050507] placeholder:text-slate-400';
  const inputLineTone = isDark
    ? 'border-slate-500/40 focus-within:border-slate-200'
    : 'border-slate-300 focus-within:border-[#050507]';

  return (
    <div
      className="relative w-full h-dvh overflow-hidden text-[#F8FAFC]"
      style={{
        background: 'linear-gradient(160deg, #0D0F14 0%, #050507 55%, #111319 100%)',
      }}
    >
      {/* 1. LATAR BELAKANG HITAM METALIK 3D + MOTIF KOTAK-KOTAK PRESISI (36px x 36px) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {/* Garis grid perak redup 36px x 36px */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(226, 232, 240, 0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(226, 232, 240, 0.07) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        {/* Titik persimpangan grid halus */}
        <div
          className="absolute inset-0 opacity-75"
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(226, 232, 240, 0.16) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
            backgroundPosition: '-0.5px -0.5px',
          }}
        />

        {/* Sorotan radial perak metalik di tengah belakang robot */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 38%, rgba(226, 232, 240, 0.14) 0%, rgba(148, 163, 184, 0.04) 40%, transparent 72%)',
          }}
        />
      </div>

      {/* 2. BAGIAN ATAS MENGAMBANG: LOGO KECIL PT SMSI & TOMBOL LAMPU DUAL-THEME */}
      <header className="absolute top-0 left-0 right-0 z-30 w-full max-w-[1440px] mx-auto px-4 py-4 sm:px-8 sm:py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl p-1.5 border border-slate-400/30 flex items-center justify-center shrink-0"
            style={{
              background: 'radial-gradient(circle at 50% 45%, #1E222D 0%, #090A0D 82%)',
              boxShadow: '0 8px 18px -6px rgba(0,0,0,0.85)',
            }}
          >
            {logoFailed ? (
              <span className="font-display font-extrabold text-[10px] text-white">SMSI</span>
            ) : (
              <img
                src={COMPANY_LOGO_URL}
                alt={`Logo Resmi ${COMPANY_FULL_NAME}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain select-none"
              />
            )}
          </div>
          <span className="font-display text-xs font-extrabold tracking-[0.2em] uppercase text-slate-200 hidden sm:inline">
            PT SMSI
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
          title={isDark ? 'Mode Terang' : 'Mode Gelap'}
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-slate-400/30 bg-[#12141B]/90 hover:bg-[#1C202B] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <Lightbulb className={`w-4 h-4 ${isDark ? 'text-amber-300' : 'text-amber-200'}`} />
        </button>
      </header>

      {/* 3. TEKS OVERLAY BERJALAN MELENGKUNG KE DALAM (CONCAVE 3D CURVED DISPLAY WALL, z-10) */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={heroRevealReady ? { opacity: 1 } : { opacity: 0 }}
        transition={{
          duration: prefersReducedMotion ? 0.25 : 1.0,
          delay: prefersReducedMotion ? 0 : 0.15,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="pointer-events-none select-none absolute inset-0 z-10 overflow-hidden"
        style={{
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 76%, rgba(0,0,0,0.22) 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 76%, rgba(0,0,0,0.22) 100%)',
        }}
      >
        <div className="absolute inset-0 smsi-concave-stage">
        {(() => {
          const renderStrip = (panelIndex: number, panelOpacity: number) => (
            <div className="smsi-concave-clip" style={{ opacity: panelOpacity }}>
              <div
                className="smsi-concave-viewport-strip"
                style={{ left: `-${panelIndex * 100}%` }}
              >
                {MARQUEE_ROWS.map((row) => {
                  const directionClass =
                    row.direction === 'left' ? 'smsi-marquee-left' : 'smsi-marquee-right';
                  const items = Array.from({ length: row.repeats }, (_, idx) => idx);
                  return (
                    <div
                      key={`${panelIndex}-${row.id}`}
                      className="w-full overflow-hidden shrink-0"
                      style={{ opacity: row.opacity }}
                    >
                      <div
                        className={`smsi-marquee-track ${directionClass}`}
                        style={
                          {
                            '--marquee-duration': `${row.durationSec}s`,
                            animationPlayState: activeModal ? 'paused' : 'running',
                          } as React.CSSProperties
                        }
                      >
                        <div className="flex items-center shrink-0">
                          {items.map((idx) => (
                            <span
                              key={`a-${panelIndex}-${row.id}-${idx}`}
                              className="smsi-marquee-outline-text text-[clamp(2.6rem,11dvh,6.6rem)] px-3 sm:px-5"
                            >
                              {row.label}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center shrink-0" aria-hidden="true">
                          {items.map((idx) => (
                            <span
                              key={`b-${panelIndex}-${row.id}-${idx}`}
                              className="smsi-marquee-outline-text text-[clamp(2.6rem,11dvh,6.6rem)] px-3 sm:px-5"
                            >
                              {row.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );

          return (
            <div className="smsi-concave-scene">
              {/* Panel Tengah (terjauh di belakang robot) */}
              <div className="smsi-concave-panel-center">
                {renderStrip(2, 0.58)}

                {/* Sayap Kiri melengkung maju ke tepi layar */}
                <div className="smsi-concave-panel-mid-l">
                  {renderStrip(1, 0.84)}
                  <div className="smsi-concave-panel-far-l">
                    {renderStrip(0, 1)}
                  </div>
                </div>

                {/* Sayap Kanan melengkung maju ke tepi layar */}
                <div className="smsi-concave-panel-mid-r">
                  {renderStrip(3, 0.84)}
                  <div className="smsi-concave-panel-far-r">
                    {renderStrip(4, 1)}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
        </div>
      </motion.div>

      {/* 3B. RADIAL VIGNETTE KEDALAMAN DI TENGAH BELAKANG ROBOT AGAR LENGKUNGAN 3D REALISTIS (z-[12]) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[12]"
        style={{
          background:
            'radial-gradient(ellipse 46% 58% at 50% 42%, rgba(5, 5, 7, 0.72) 0%, rgba(5, 5, 7, 0.36) 44%, rgba(5, 5, 7, 0.08) 74%, transparent 100%)',
        }}
      />

      {/* 3C. LAYER 3: JUDUL RAKSASA VERTIKAL-TINGGI "PT SMSI" DI BELAKANG KEPALA & BAHU ROBOT (z-[16]) */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
        animate={heroRevealReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
        transition={{
          duration: prefersReducedMotion ? 0.25 : 1.15,
          delay: prefersReducedMotion ? 0 : 0.25,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="pointer-events-none select-none absolute inset-x-0 top-[11dvh] sm:top-[9dvh] md:top-[7.5dvh] z-[16] flex items-start justify-center px-2"
      >
        <p
          className="font-['Anton',Impact,sans-serif] text-[28vw] sm:text-[24vw] md:text-[250px] lg:text-[275px] leading-[0.84] tracking-[0.02em] uppercase text-white whitespace-nowrap text-center origin-top"
          style={{
            transform: 'scaleY(1.22)',
            textShadow:
              '0 14px 36px rgba(0, 0, 0, 0.78), 0 4px 12px rgba(0, 0, 0, 0.65)',
          }}
        >
          PT SMSI
        </p>
      </motion.div>

      {/* 4. FULL-SCREEN ROBOT PT SMSI (z-20) + 3D POP-OUT & RIM LIGHTING + SHADOW PERUT (z-[25]) */}
      <div className="relative z-20 w-full h-full flex items-start justify-center pt-4 sm:pt-5 overflow-hidden pointer-events-none">
        <motion.div
          initial={prefersReducedMotion ? false : { y: '32%', opacity: 0 }}
          animate={heroRevealReady ? { y: '0%', opacity: 1 } : { y: '32%', opacity: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0.25 : 1.9,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{ willChange: 'transform, opacity' }}
          className="relative w-full h-full flex items-start justify-center"
        >
          {!robotFailed ? (
            <img
              src={robotSrc}
              alt="Robot Futuristik Putih-Silver dengan Logo SMSi PT Sentosa Makmur Sejahtera Indonesia"
              referrerPolicy="no-referrer"
              onError={handleRobotError}
              className="w-[115%] max-w-[540px] md:max-w-[660px] h-[88dvh] md:h-[94dvh] object-contain object-top mx-auto select-none pointer-events-none shrink-0"
              style={{
                filter:
                  'contrast(1.06) drop-shadow(0 24px 36px rgba(0, 0, 0, 0.95)) drop-shadow(0 -2px 16px rgba(226, 232, 240, 0.25))',
              }}
            />
          ) : (
            <div className="h-[60dvh] w-72 mt-16 rounded-3xl border border-slate-400/20 bg-[#0D0F14] flex items-center justify-center">
              <span className="font-display font-extrabold text-3xl tracking-widest text-slate-300">
                SMSi
              </span>
            </div>
          )}

          {/* Shadow hitam berlapis menyorot naik dari dasar layar dan memudar ke bagian perut robot */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[25]"
            style={{
              background:
                'linear-gradient(to top, #050507 0%, #050507 20%, rgba(5, 5, 7, 0.92) 34%, rgba(5, 5, 7, 0.55) 48%, rgba(5, 5, 7, 0.15) 62%, transparent 75%)',
            }}
          />
        </motion.div>
      </div>

      {/* 5. LANDASAN HITAM DASAR LAYAR UNTUK KONTRAST TEKS SKRIP & TOMBOL BAWAH */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 z-[25] h-52 sm:h-56 bg-gradient-to-t from-[#050507] via-[#050507]/82 to-transparent"
      />

      {/* 6. LAYER 5 (PALING DEPAN): TEKS SKRIP KALIGRAFI, DESKRIPSI ITALIC, ✦ ✦ ✦ & TOMBOL RAMPING */}
      <div className="absolute bottom-5 left-0 right-0 z-30 px-4 flex flex-col items-center">
        <motion.div
          initial={prefersReducedMotion ? false : { y: 24, opacity: 0 }}
          animate={heroRevealReady ? { y: 0, opacity: 1 } : { y: 24, opacity: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0.25 : 0.85,
            delay: prefersReducedMotion ? 0 : 1.45,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="pointer-events-none select-none flex flex-col items-center text-center mb-3.5 max-w-2xl"
        >
          {/* Teks Signature / Tanda Tangan di depan dada/perut bawah robot */}
          <p
            className="font-['Mrs_Saint_Delafield',cursive] text-[clamp(2.45rem,8vw,4.4rem)] leading-[0.98] text-white font-normal text-balance"
            style={{
              textShadow:
                '0 4px 18px rgba(0, 0, 0, 0.96), 0 2px 6px rgba(0, 0, 0, 0.92), 0 0 28px rgba(5, 5, 7, 0.82)',
            }}
          >
            Sentosa Makmur Sejahtera Indonesia
          </p>

          {/* Deskripsi singkat italic sans-serif putih lembut (2 baris) */}
          <p
            className="mt-1.5 font-['Plus_Jakarta_Sans'] italic font-normal text-[11px] sm:text-xs md:text-[13px] text-slate-200/92 leading-relaxed max-w-md text-balance"
            style={{
              textShadow: '0 2px 10px rgba(0, 0, 0, 0.92)',
            }}
          >
            Portal manajemen keuangan dan operasional terpadu vendor jaringan PLN untuk monitoring proyek, material, dan absensi secara real-time.
          </p>

          {/* 3 ikon bintang kilau editorial */}
          <div
            aria-hidden="true"
            className="mt-2.5 flex items-center justify-center gap-3 text-white/90 text-[10px] sm:text-xs leading-none"
            style={{
              textShadow: '0 0 12px rgba(255, 255, 255, 0.45)',
            }}
          >
            <span>✦</span>
            <span>✦</span>
            <span>✦</span>
          </div>
        </motion.div>

        {/* Dua tombol berjejer ramping + tautan akun demo */}
        <motion.div
          initial={prefersReducedMotion ? false : { y: 28, opacity: 0 }}
          animate={heroRevealReady ? { y: 0, opacity: 1 } : { y: 28, opacity: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0.25 : 0.8,
            delay: prefersReducedMotion ? 0 : 1.75,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="w-full flex flex-col items-center"
        >
          <div className="grid grid-cols-2 gap-2.5 max-w-sm mx-auto w-full">
            {/* Tombol Kiri: Log in */}
            <button
              type="button"
              onClick={() => openModal('login')}
              className="h-11 rounded-xl text-sm font-bold bg-[#12141B] hover:bg-[#1B1F29] border border-slate-400/40 hover:border-slate-300/70 text-white cursor-pointer transition-all active:scale-[0.98]"
            >
              Log in
            </button>

            {/* Tombol Kanan: Buat Akun */}
            <button
              type="button"
              onClick={() => openModal('register')}
              className="h-11 rounded-xl text-sm font-bold bg-gradient-to-b from-white to-slate-200 hover:from-white hover:to-slate-100 text-slate-950 shadow-[0_8px_20px_-6px_rgba(255,255,255,0.28),inset_0_1px_1px_rgba(255,255,255,0.95)] cursor-pointer transition-all active:scale-[0.98]"
            >
              Buat Akun
            </button>
          </div>

          <button
            type="button"
            onClick={() => openModal('demo')}
            className="mt-2.5 text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer transition-colors"
          >
            Masuk Cepat Akun Demo (7 Peran)
          </button>
        </motion.div>
      </div>

      {/* 5. MODAL / PANEL: LOG IN, BUAT AKUN, ATAU AKUN DEMO (7 PERAN RBAC) */}
      <AnimatePresence>
        {activeModal && (
          <motion.div
            key="auth-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setActiveModal(null)}
            className="fixed inset-0 z-50 bg-black/78 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              key={`auth-modal-${activeModal}`}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
              transition={MODAL_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg silver-frame-3d my-auto"
              role="dialog"
              aria-modal="true"
              aria-label={
                activeModal === 'login'
                  ? 'Form Log in PT SMSI'
                  : activeModal === 'register'
                    ? 'Form Pendaftaran Akun Baru PT SMSI'
                    : 'Masuk Cepat Akun Demo 7 Peran'
              }
            >
              <div
                className={`rounded-[28px] overflow-hidden border border-slate-400/25 dark:border-transparent ${
                  isDark ? 'text-white' : 'text-[#050507] light-beam-section'
                }`}
                style={{
                  background: isDark
                    ? 'linear-gradient(180deg, rgba(28, 28, 32, 0.92) 0%, rgba(12, 12, 14, 0.98) 100%)'
                    : 'radial-gradient(circle at 100% 0%, rgba(15,23,42,0.14) 0%, transparent 45%), linear-gradient(145deg, #FFFFFF 0%, #EEF2F6 100%)',
                  boxShadow: isDark
                    ? 'inset 0 1px 1px rgba(255, 255, 255, 0.25), inset 0 -1px 1px rgba(255, 255, 255, 0.15), 0 12px 30px rgba(0, 0, 0, 0.6)'
                    : '0 28px 60px -12px rgba(0,0,0,0.85)',
                }}
              >
                {/* Header Modal */}
                <div className="px-6 pt-5 pb-4 border-b border-slate-400/20 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h2 className={`font-display text-lg sm:text-xl font-extrabold tracking-tight ${labelTone}`}>
                      {activeModal === 'login'
                        ? 'Log in Portal PT SMSI'
                        : activeModal === 'register'
                          ? 'Buat Akun Baru'
                          : 'Masuk Cepat Akun Demo'}
                    </h2>
                    <p className={`text-xs ${mutedTone}`}>
                      {activeModal === 'login'
                        ? 'Masukkan Email/Username dan Password Anda'
                        : activeModal === 'register'
                          ? 'Pendaftaran masuk ke antrean persetujuan Admin Aplikasi'
                          : 'Pilih salah satu dari 7 peran RBAC untuk masuk 1 klik'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    aria-label="Tutup panel"
                    className={`w-8 h-8 rounded-full border border-slate-400/30 flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isDark
                        ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                        : 'text-slate-600 hover:bg-slate-200 hover:text-[#050507]'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Isi Modal */}
                <div className="p-6 max-h-[75dvh] overflow-y-auto">
                  {activeModal === 'login' && (
                    <form onSubmit={handleLogin} className="space-y-5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-email"
                          className={`block text-xs font-extrabold uppercase tracking-wider ${labelTone}`}
                        >
                          Email / Username
                        </label>
                        <div className={`flex items-center gap-2.5 border-b-2 pb-2 pt-1 transition-colors ${inputLineTone}`}>
                          <Mail className={`w-4 h-4 shrink-0 ${mutedTone}`} />
                          <input
                            id="login-email"
                            type="text"
                            required
                            autoFocus
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="username atau nama@ptsmsi.co.id"
                            className={`w-full bg-transparent text-sm font-medium outline-none ${inputTone}`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-password"
                          className={`block text-xs font-extrabold uppercase tracking-wider ${labelTone}`}
                        >
                          Password
                        </label>
                        <div className={`flex items-center gap-2.5 border-b-2 pb-2 pt-1 transition-colors ${inputLineTone}`}>
                          <Lock className={`w-4 h-4 shrink-0 ${mutedTone}`} />
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Masukkan password"
                            className={`w-full bg-transparent text-sm font-medium outline-none ${inputTone}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            className={`${mutedTone} ${
                              isDark ? 'hover:text-white' : 'hover:text-[#050507]'
                            } p-1 cursor-pointer transition-colors`}
                            aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {error && (
                        <div className="text-xs font-semibold text-[#EF4444] bg-[#EF4444]/15 rounded-xl px-4 py-3 border border-[#EF4444]/35">
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading || demoLoadingRole !== null}
                        className="w-full h-11 md:h-12 btn-silver-neu-3d !rounded-xl font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {loading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <KeyRound className="w-4 h-4" />
                        )}
                        <span>{loading ? 'Memverifikasi...' : 'Log in'}</span>
                      </button>

                      <div className="flex items-center justify-between gap-2 text-xs pt-1">
                        <button
                          type="button"
                          onClick={() => openModal('register')}
                          className={`font-bold underline underline-offset-4 cursor-pointer ${mutedTone} ${
                            isDark ? 'hover:text-white' : 'hover:text-[#050507]'
                          }`}
                        >
                          Buat Akun Baru
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal('demo')}
                          className={`font-bold underline underline-offset-4 cursor-pointer ${mutedTone} ${
                            isDark ? 'hover:text-white' : 'hover:text-[#050507]'
                          }`}
                        >
                          Akun Demo (7 Peran)
                        </button>
                      </div>
                    </form>
                  )}

                  {activeModal === 'register' && (
                    <form onSubmit={handleRegister} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className={`block text-xs font-extrabold uppercase tracking-wider ${labelTone}`}>
                          Nama Lengkap
                        </label>
                        <div className={`flex items-center gap-2.5 border-b-2 pb-2 pt-1 transition-colors ${inputLineTone}`}>
                          <User className={`w-4 h-4 shrink-0 ${mutedTone}`} />
                          <input
                            type="text"
                            required
                            autoFocus
                            value={regNama}
                            onChange={(e) => setRegNama(e.target.value)}
                            placeholder="Nama lengkap staf"
                            className={`w-full bg-transparent text-sm font-medium outline-none ${inputTone}`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className={`block text-xs font-extrabold uppercase tracking-wider ${labelTone}`}>
                          Jabatan yang Diajukan
                        </label>
                        <div className={`flex items-center gap-2.5 border-b-2 pb-2 pt-1 transition-colors ${inputLineTone}`}>
                          <Briefcase className={`w-4 h-4 shrink-0 ${mutedTone}`} />
                          <input
                            type="text"
                            required
                            value={regJabatan}
                            onChange={(e) => setRegJabatan(e.target.value)}
                            placeholder="Contoh: Supervisor Area Serpong"
                            className={`w-full bg-transparent text-sm font-medium outline-none ${inputTone}`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className={`block text-xs font-extrabold uppercase tracking-wider ${labelTone}`}>
                          Email
                        </label>
                        <div className={`flex items-center gap-2.5 border-b-2 pb-2 pt-1 transition-colors ${inputLineTone}`}>
                          <Mail className={`w-4 h-4 shrink-0 ${mutedTone}`} />
                          <input
                            type="email"
                            required
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="staf@ptsmsi.co.id"
                            className={`w-full bg-transparent text-sm font-medium outline-none ${inputTone}`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className={`block text-xs font-extrabold uppercase tracking-wider ${labelTone}`}>
                          Password (min. 6 karakter)
                        </label>
                        <div className={`flex items-center gap-2.5 border-b-2 pb-2 pt-1 transition-colors ${inputLineTone}`}>
                          <Lock className={`w-4 h-4 shrink-0 ${mutedTone}`} />
                          <input
                            type={showRegPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Minimal 6 karakter"
                            className={`w-full bg-transparent text-sm font-medium outline-none ${inputTone}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword((s) => !s)}
                            className={`${mutedTone} ${
                              isDark ? 'hover:text-white' : 'hover:text-[#050507]'
                            } p-1 cursor-pointer transition-colors`}
                            aria-label={showRegPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                          >
                            {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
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

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full h-11 md:h-12 btn-silver-neu-3d !rounded-xl font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {loading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserPlus className="w-4 h-4" />
                        )}
                        <span>{loading ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran'}</span>
                      </button>

                      <div className="text-center pt-1">
                        <button
                          type="button"
                          onClick={() => openModal('login')}
                          className={`text-xs font-bold underline underline-offset-4 cursor-pointer ${mutedTone} ${
                            isDark ? 'hover:text-white' : 'hover:text-[#050507]'
                          }`}
                        >
                          Sudah punya akun? Kembali ke Log in
                        </button>
                      </div>
                    </form>
                  )}

                  {activeModal === 'demo' && (
                    <div className="space-y-3">
                      {error && (
                        <div className="text-xs font-semibold text-[#EF4444] bg-[#EF4444]/15 rounded-xl px-4 py-3 border border-[#EF4444]/35">
                          {error}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2.5">
                        {DEMO_ROLES.map((item) => {
                          const Icon = item.icon;
                          const isBusy = demoLoadingRole === item.role;
                          return (
                            <button
                              key={item.role}
                              type="button"
                              disabled={loading || demoLoadingRole !== null}
                              onClick={() => handleDemoLogin(item.role)}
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
                                <p className={`text-xs font-extrabold truncate ${labelTone}`}>
                                  {item.title}
                                </p>
                                <p className={`text-[11px] truncate ${mutedTone}`}>
                                  {item.subtitle}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
