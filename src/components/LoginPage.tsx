import React, { useEffect, useState } from 'react';
import {
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  Briefcase,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Compass,
  Crown,
  Eye,
  EyeOff,
  HardHat,
  KeyRound,
  Lightbulb,
  Loader2,
  Lock,
  Mail,
  Package,
  PackageCheck,
  Shield,
  ShieldCheck,
  Truck,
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
import { buildDefaultDemoProfile, preloadSupabaseProfiles } from '../lib/supabaseData';
import {
  DAILY_FIELD_ROLES,
  DAILY_FIELD_ROLE_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  isFieldWorkerRole,
  normalizeRole,
  type DailyFieldRole,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from '../types';
import { COMPANY_FULL_NAME, COMPANY_LOGO_URL } from '../utils/format';

interface LoginPageProps {
  onAuthenticated?: (
    token: string,
    user: UserProfile,
    rolePermissions?: Record<UserRole, ModuleId[]>
  ) => void;
  heroRevealReady?: boolean;
  isTransitionClone?: boolean;
  isPreparingDashboard?: boolean;
}

interface DemoRoleOption {
  role: UserRole;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DEMO_ROLES: DemoRoleOption[] = [
  {
    role: 'admin_aplikasi',
    title: 'Admin Aplikasi (Super Admin)',
    subtitle: ROLE_DESCRIPTIONS.admin_aplikasi,
    icon: Shield,
  },
  {
    role: 'direktur_utama',
    title: 'Direktur Utama',
    subtitle: ROLE_DESCRIPTIONS.direktur_utama,
    icon: Crown,
  },
  {
    role: 'manager_teknik',
    title: ROLE_LABELS.manager_teknik,
    subtitle: ROLE_DESCRIPTIONS.manager_teknik,
    icon: Compass,
  },
  {
    role: 'direktur_keuangan',
    title: ROLE_LABELS.direktur_keuangan,
    subtitle: ROLE_DESCRIPTIONS.direktur_keuangan,
    icon: Calculator,
  },
  {
    role: 'admin_kantor',
    title: 'Admin Kantor (Rekap & Verifikasi)',
    subtitle: ROLE_DESCRIPTIONS.admin_kantor,
    icon: Users,
  },
  {
    role: 'kepala_gudang',
    title: ROLE_LABELS.kepala_gudang,
    subtitle: ROLE_DESCRIPTIONS.kepala_gudang,
    icon: PackageCheck,
  },
  {
    role: 'staf_gudang',
    title: ROLE_LABELS.staf_gudang,
    subtitle: ROLE_DESCRIPTIONS.staf_gudang,
    icon: Package,
  },
  {
    role: 'staf_teknik',
    title: ROLE_LABELS.staf_teknik,
    subtitle: ROLE_DESCRIPTIONS.staf_teknik,
    icon: HardHat,
  },
  {
    role: 'mandor',
    title: ROLE_LABELS.mandor,
    subtitle: ROLE_DESCRIPTIONS.mandor,
    icon: ShieldCheck,
  },
  {
    role: 'laden',
    title: ROLE_LABELS.laden,
    subtitle: ROLE_DESCRIPTIONS.laden,
    icon: ClipboardList,
  },
  {
    role: 'karyawan_lapangan',
    title: ROLE_LABELS.karyawan_lapangan,
    subtitle: ROLE_DESCRIPTIONS.karyawan_lapangan,
    icon: UserCheck,
  },
  {
    role: 'driver',
    title: ROLE_LABELS.driver,
    subtitle: ROLE_DESCRIPTIONS.driver,
    icon: Truck,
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

export const LoginPage: React.FC<LoginPageProps> = ({
  onAuthenticated,
  heroRevealReady = true,
  isTransitionClone = false,
  isPreparingDashboard = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const skipEntrance = Boolean(prefersReducedMotion || isTransitionClone);
  const { isDark, toggleTheme } = useTheme();
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [sheetView, setSheetView] = useState<'login' | 'register' | 'demo'>('login');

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
  const [selectedDailyRole, setSelectedDailyRole] = useState<DailyFieldRole>('karyawan_lapangan');
  const [pendingDemoFieldRole, setPendingDemoFieldRole] = useState<DailyFieldRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const emailLower = email.trim().toLowerCase();
  const showManualDailyRoleSelector =
    emailLower.includes('karyawan') ||
    emailLower.includes('mandor') ||
    emailLower.includes('laden') ||
    emailLower.includes('driver') ||
    emailLower.includes('lapangan');

  const applySelfAssignedRole = async (
    token: string,
    user: UserProfile,
    dailyRole: DailyFieldRole
  ): Promise<UserProfile> => {
    if (!isFieldWorkerRole(user.role)) return user;
    try {
      await apiFetch('/api/penugasan-harian', {
        method: 'POST',
        token,
        body: {
          mode: 'self_assign',
          peran_hari_ini: dailyRole,
          catatan: `Dipilih saat login: ${DAILY_FIELD_ROLE_LABELS[dailyRole]}`,
        },
      });
    } catch {
      // Tetap lanjut dengan peran harian terpilih di sisi klien
    }
    return { ...user, peran_hari_ini: dailyRole };
  };

  useEffect(() => {
    if (isTransitionClone) return;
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
  }, [isTransitionClone]);

  useEffect(() => {
    if (isTransitionClone || !activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, isTransitionClone]);

  const openModal = (modal: ActiveModal) => {
    if (modal) {
      setSheetView(modal);
    }
    setActiveModal(modal);
    setPendingDemoFieldRole(null);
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
      const shouldSelfAssign =
        showManualDailyRoleSelector && isFieldWorkerRole(res.user.role);
      const finalUser: UserProfile = shouldSelfAssign
        ? { ...res.user, peran_hari_ini: selectedDailyRole }
        : res.user;
      if (shouldSelfAssign) {
        void applySelfAssignedRole(res.token, res.user, selectedDailyRole);
      }
      onAuthenticated?.(res.token, finalUser, res.role_permissions);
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
              role: normalizeRole(data.user.user_metadata?.role || 'karyawan_lapangan'),
              jabatan: (data.user.user_metadata?.jabatan as string) || 'Staf Operasional',
              status_akun: 'Aktif',
              created_at: data.user.created_at || new Date().toISOString(),
            };
            onAuthenticated?.(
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

  const handleDemoLogin = async (role: UserRole, overrideDailyRole?: DailyFieldRole) => {
    if (isFieldWorkerRole(role) && !overrideDailyRole) {
      setPendingDemoFieldRole(role);
      setSelectedDailyRole(role);
      setError(null);
      return;
    }
    setError(null);
    setDemoLoadingRole(role);
    try {
      const res = await apiFetch<{
        token: string;
        user: UserProfile;
        role_permissions?: Record<UserRole, ModuleId[]>;
      }>('/api/auth/demo', {
        method: 'POST',
        body: { role, peran_hari_ini: overrideDailyRole },
      });
      const shouldSelfAssign = Boolean(overrideDailyRole && isFieldWorkerRole(res.user.role));
      const finalUser: UserProfile =
        role === 'admin_kantor'
          ? {
              ...res.user,
              role: 'admin_kantor',
              peran_hari_ini: 'admin_kantor',
            }
          : role === 'admin_aplikasi'
            ? {
                ...res.user,
                role: 'admin_aplikasi',
                peran_hari_ini: undefined,
              }
            : role === 'manager_teknik'
              ? {
                  ...res.user,
                  role: 'manager_teknik',
                  peran_hari_ini: undefined,
                }
              : shouldSelfAssign && overrideDailyRole
                ? { ...res.user, peran_hari_ini: overrideDailyRole }
                : !isFieldWorkerRole(role)
                  ? { ...res.user, role, peran_hari_ini: undefined }
                  : res.user;
      if (shouldSelfAssign && overrideDailyRole) {
        void applySelfAssignedRole(res.token, res.user, overrideDailyRole);
      }
      onAuthenticated?.(res.token, finalUser, res.role_permissions);
    } catch {
      // Fallback langsung masuk (anti-gagal): jangan blokir user saat Supabase lambat/offline sementara
      const fallbackBase = buildDefaultDemoProfile(role, overrideDailyRole);
      const fallbackUser: UserProfile =
        role === 'admin_kantor'
          ? { ...fallbackBase, role: 'admin_kantor', peran_hari_ini: 'admin_kantor' }
          : role === 'admin_aplikasi' || role === 'manager_teknik' || !isFieldWorkerRole(role)
            ? { ...fallbackBase, role, peran_hari_ini: undefined }
            : overrideDailyRole
              ? { ...fallbackBase, peran_hari_ini: overrideDailyRole }
              : fallbackBase;
      const fallbackToken = `supabase-session:${fallbackUser.id}:${fallbackUser.role}`;
      onAuthenticated?.(
        fallbackToken,
        fallbackUser,
        structuredClone(DEFAULT_ROLE_PERMISSIONS)
      );
    } finally {
      setDemoLoadingRole(null);
    }
  };

  const sheetLabelTone = 'text-[#F8FAFC]';
  const sheetMutedTone = 'text-slate-300/75';
  const sheetInputTone = 'text-[#F8FAFC] placeholder:text-slate-400/70';
  const sheetInputLineTone = 'border-slate-400/35 focus-within:border-white/85';
  const isSheetOpen = activeModal !== null;

  return (
    <div
      className="relative w-full h-dvh overflow-hidden text-[#F8FAFC]"
      style={{
        background: 'linear-gradient(160deg, #0D0F14 0%, #050507 55%, #111319 100%)',
      }}
    >
      {/* 1. LATAR BELAKANG HITAM METALIK 3D + MOTIF KOTAK-KOTAK PRESISI (36px x 36px) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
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
        initial={skipEntrance ? false : { opacity: 0 }}
        animate={heroRevealReady || isTransitionClone ? { opacity: 1 } : { opacity: 0 }}
        transition={{
          duration: skipEntrance ? 0 : 1.0,
          delay: skipEntrance ? 0 : 0.15,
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
                            animationPlayState:
                              activeModal || isTransitionClone ? 'paused' : 'running',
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
        initial={skipEntrance ? false : { opacity: 0, y: 20 }}
        animate={heroRevealReady || isTransitionClone ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
        transition={{
          duration: skipEntrance ? 0 : 1.15,
          delay: skipEntrance ? 0 : 0.25,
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
          initial={skipEntrance ? false : { y: '32%', opacity: 0 }}
          animate={
            heroRevealReady || isTransitionClone
              ? { y: '0%', opacity: 1 }
              : { y: '32%', opacity: 0 }
          }
          transition={{
            duration: skipEntrance ? 0 : 1.9,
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

      {/* 6. LAYER 5 (PALING DEPAN): TEKS SKRIP KALIGRAFI, DESKRIPSI ITALIC, ✦ ✦ ✦ & TOMBOL 3D */}
      <div
        className={`absolute bottom-5 left-0 right-0 z-30 px-4 flex flex-col items-center smsi-cta-group ${
          isSheetOpen ? 'smsi-cta-hidden' : ''
        }`}
        aria-hidden={isSheetOpen}
      >
        <motion.div
          initial={skipEntrance ? false : { y: 24, opacity: 0 }}
          animate={heroRevealReady || isTransitionClone ? { y: 0, opacity: 1 } : { y: 24, opacity: 0 }}
          transition={{
            duration: skipEntrance ? 0 : 0.85,
            delay: skipEntrance ? 0 : 1.45,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="pointer-events-none select-none flex flex-col items-center text-center mb-3 max-w-xl"
        >
          {/* Deskripsi singkat italic sans-serif putih lembut */}
          <p
            className="font-['Plus_Jakarta_Sans'] italic font-normal text-[10.5px] sm:text-xs text-slate-200/88 leading-relaxed max-w-md text-balance"
            style={{
              textShadow: '0 2px 10px rgba(0, 0, 0, 0.92)',
            }}
          >
            Portal manajemen keuangan dan operasional terpadu vendor jaringan PLN untuk monitoring proyek, material, dan absensi secara real-time.
          </p>

          {/* 3 ikon bintang kilau editorial */}
          <div
            aria-hidden="true"
            className="mt-1.5 flex items-center justify-center gap-2.5 text-white/80 text-[9px] sm:text-[10px] leading-none"
            style={{
              textShadow: '0 0 10px rgba(255, 255, 255, 0.4)',
            }}
          >
            <span>✦</span>
            <span>✦</span>
            <span>✦</span>
          </div>

          {/* Teks Signature / Tanda Tangan proporsional tepat di area bawah robot & di atas tombol Login */}
          <p
            className="mt-2 font-['Mrs_Saint_Delafield',cursive] text-[20px] sm:text-[22px] md:text-[26px] lg:text-[28px] leading-[1.08] tracking-[0.02em] text-white font-normal text-balance"
            style={{
              textShadow:
                '0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 3px rgba(0, 0, 0, 0.85)',
            }}
          >
            Sentosa Makmur Sejahtera Indonesia
          </p>
        </motion.div>

        {/* Dua tombol berjejer 3D + tautan akun demo */}
        <motion.div
          initial={skipEntrance ? false : { y: 28, opacity: 0 }}
          animate={heroRevealReady || isTransitionClone ? { y: 0, opacity: 1 } : { y: 28, opacity: 0 }}
          transition={{
            duration: skipEntrance ? 0 : 0.8,
            delay: skipEntrance ? 0 : 1.75,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="w-full flex flex-col items-center"
        >
          {isPreparingDashboard ? (
            <div className="max-w-sm mx-auto w-full">
              <button
                type="button"
                disabled
                className="btn-login-tactile-3d w-full h-11 rounded-xl text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 cursor-wait"
              >
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Menyiapkan Dashboard...</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto w-full">
              {/* Tombol Kiri: Log in (Hitam 3D Tactile / Bevel Metalik) */}
              <button
                type="button"
                tabIndex={isSheetOpen ? -1 : 0}
                onClick={() => openModal('login')}
                className="btn-login-tactile-3d h-11 rounded-xl text-sm font-bold tracking-wide cursor-pointer"
              >
                Log in
              </button>

              {/* Tombol Kanan: Buat Akun (Putih Neumorphism 3D Hidup) */}
              <button
                type="button"
                tabIndex={isSheetOpen ? -1 : 0}
                onClick={() => openModal('register')}
                className="btn-register-neu-3d h-11 rounded-xl text-sm font-bold tracking-wide cursor-pointer"
              >
                Buat Akun
              </button>
            </div>
          )}

          {!isPreparingDashboard && (
            <button
              type="button"
              tabIndex={isSheetOpen ? -1 : 0}
              onClick={() => openModal('demo')}
              className="mt-3 text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer transition-colors"
            >
              Masuk Cepat Akun Demo (12 Peran)
            </button>
          )}
        </motion.div>
      </div>

      {/* 7. SCRIM BAWAH TIPIS (ROBOT DI ATAS TETAP UTUH & TERANG) */}
      {!isTransitionClone && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setActiveModal(null)}
            className={`smsi-bottom-sheet-scrim ${isSheetOpen ? 'smsi-bottom-sheet-scrim-open' : ''}`}
          />

      {/* 8. BOTTOM-SHEET CARD FORM (KACA GELAP 3D, NAIK PERLAHAN DARI BAWAH) */}
      <section
        role="dialog"
        aria-modal={isSheetOpen}
        aria-hidden={!isSheetOpen}
        aria-label={
          sheetView === 'login'
            ? 'Form Log in PT SMSI'
            : sheetView === 'register'
              ? 'Form Pendaftaran Akun Baru PT SMSI'
              : 'Masuk Cepat Akun Demo 12 Peran'
        }
        className={`smsi-bottom-sheet ${isSheetOpen ? 'smsi-bottom-sheet-open' : ''}`}
      >
        {/* Header Bottom-Sheet + Handle + Tombol Tutup/Turunkan */}
        <div className="relative z-10 shrink-0 px-5 pt-2.5 pb-3 border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Turunkan panel form"
            className="mx-auto mb-2 flex h-4 w-16 items-center justify-center cursor-pointer group"
          >
            <span className="h-1 w-10 rounded-full bg-white/30 group-hover:bg-white/60 transition-colors" />
          </button>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className={`font-display text-base sm:text-lg font-extrabold tracking-tight ${sheetLabelTone}`}>
                {sheetView === 'login'
                  ? 'Log in Portal PT SMSI'
                  : sheetView === 'register'
                    ? 'Buat Akun Baru'
                    : 'Masuk Cepat Akun Demo'}
              </h2>
              <p className={`text-[11px] sm:text-xs ${sheetMutedTone}`}>
                {sheetView === 'login'
                  ? 'Masukkan Email/Username dan Password Anda'
                  : sheetView === 'register'
                    ? 'Pendaftaran masuk ke antrean persetujuan Admin Aplikasi'
                    : 'Pilih salah satu dari 12 peran RBAC untuk masuk 1 klik'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Tutup dan kembali ke pilihan tombol"
              title="Tutup panel"
              className="h-8 w-8 rounded-full border border-white/18 bg-white/8 hover:bg-white/16 text-slate-200 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Konten Form (Scrollable rapi di dalam max-height 50dvh) */}
        <div className="relative z-10 smsi-bottom-sheet-scroll px-5 pt-3.5 pb-5">
          {sheetView === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="login-email"
                  className={`block text-[11px] font-extrabold uppercase tracking-wider ${sheetLabelTone}`}
                >
                  Email / Username
                </label>
                <div className={`flex items-center gap-2.5 border-b pb-1.5 pt-0.5 transition-colors ${sheetInputLineTone}`}>
                  <Mail className={`w-4 h-4 shrink-0 ${sheetMutedTone}`} />
                  <input
                    id="login-email"
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="username atau nama@ptsmsi.co.id"
                    className={`w-full bg-transparent text-sm font-medium outline-none ${sheetInputTone}`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="login-password"
                  className={`block text-[11px] font-extrabold uppercase tracking-wider ${sheetLabelTone}`}
                >
                  Password
                </label>
                <div className={`flex items-center gap-2.5 border-b pb-1.5 pt-0.5 transition-colors ${sheetInputLineTone}`}>
                  <Lock className={`w-4 h-4 shrink-0 ${sheetMutedTone}`} />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className={`w-full bg-transparent text-sm font-medium outline-none ${sheetInputTone}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className={`${sheetMutedTone} hover:text-white p-1 cursor-pointer transition-colors`}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {showManualDailyRoleSelector && (
                <div className="rounded-2xl border border-white/12 bg-white/5 p-3 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-200">
                    Sebagai apa Anda hari ini?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {DAILY_FIELD_ROLES.map((r) => {
                      const active = selectedDailyRole === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setSelectedDailyRole(r)}
                          className={`min-h-[38px] rounded-xl px-2.5 py-2 text-[11px] font-bold border cursor-pointer transition-colors ${
                            active
                              ? 'btn-silver-neu-3d border-white/40 text-[#F8FAFC]'
                              : 'border-white/12 bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          {DAILY_FIELD_ROLE_LABELS[r]}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Fitur Absensi, Uang Makan &amp; Gaji Bulanan tetap aktif di semua pilihan.
                  </p>
                </div>
              )}

              {error && (
                <div className="text-xs font-semibold text-[#FCA5A5] bg-[#EF4444]/15 rounded-xl px-3.5 py-2.5 border border-[#EF4444]/35">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || demoLoadingRole !== null}
                className="btn-login-tactile-3d w-full h-11 rounded-xl font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>{loading ? 'Memverifikasi...' : 'Log in'}</span>
              </button>

              <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                <button
                  type="button"
                  onClick={() => openModal('register')}
                  className={`font-bold underline underline-offset-4 cursor-pointer ${sheetMutedTone} hover:text-white`}
                >
                  Buat Akun Baru
                </button>
                <button
                  type="button"
                  onClick={() => openModal('demo')}
                  className={`font-bold underline underline-offset-4 cursor-pointer ${sheetMutedTone} hover:text-white`}
                >
                  Akun Demo (12 Peran)
                </button>
              </div>
            </form>
          )}

          {sheetView === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="space-y-1">
                <label className={`block text-[11px] font-extrabold uppercase tracking-wider ${sheetLabelTone}`}>
                  Nama Lengkap
                </label>
                <div className={`flex items-center gap-2.5 border-b pb-1.5 pt-0.5 transition-colors ${sheetInputLineTone}`}>
                  <User className={`w-4 h-4 shrink-0 ${sheetMutedTone}`} />
                  <input
                    type="text"
                    required
                    value={regNama}
                    onChange={(e) => setRegNama(e.target.value)}
                    placeholder="Nama lengkap staf"
                    className={`w-full bg-transparent text-sm font-medium outline-none ${sheetInputTone}`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className={`block text-[11px] font-extrabold uppercase tracking-wider ${sheetLabelTone}`}>
                  Jabatan yang Diajukan
                </label>
                <div className={`flex items-center gap-2.5 border-b pb-1.5 pt-0.5 transition-colors ${sheetInputLineTone}`}>
                  <Briefcase className={`w-4 h-4 shrink-0 ${sheetMutedTone}`} />
                  <input
                    type="text"
                    required
                    value={regJabatan}
                    onChange={(e) => setRegJabatan(e.target.value)}
                    placeholder="Contoh: Supervisor Area Serpong"
                    className={`w-full bg-transparent text-sm font-medium outline-none ${sheetInputTone}`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className={`block text-[11px] font-extrabold uppercase tracking-wider ${sheetLabelTone}`}>
                  Email
                </label>
                <div className={`flex items-center gap-2.5 border-b pb-1.5 pt-0.5 transition-colors ${sheetInputLineTone}`}>
                  <Mail className={`w-4 h-4 shrink-0 ${sheetMutedTone}`} />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="staf@ptsmsi.co.id"
                    className={`w-full bg-transparent text-sm font-medium outline-none ${sheetInputTone}`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className={`block text-[11px] font-extrabold uppercase tracking-wider ${sheetLabelTone}`}>
                  Password (min. 6 karakter)
                </label>
                <div className={`flex items-center gap-2.5 border-b pb-1.5 pt-0.5 transition-colors ${sheetInputLineTone}`}>
                  <Lock className={`w-4 h-4 shrink-0 ${sheetMutedTone}`} />
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className={`w-full bg-transparent text-sm font-medium outline-none ${sheetInputTone}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((s) => !s)}
                    className={`${sheetMutedTone} hover:text-white p-1 cursor-pointer transition-colors`}
                    aria-label={showRegPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="text-xs font-semibold text-[#FCA5A5] bg-[#EF4444]/15 rounded-xl px-3.5 py-2.5 border border-[#EF4444]/35">
                  {error}
                </div>
              )}

              {regSuccess && (
                <div className="text-xs font-semibold text-[#86EFAC] bg-[#22C55E]/15 rounded-xl px-3.5 py-2.5 border border-[#22C55E]/35 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-register-neu-3d w-full h-11 rounded-xl font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{loading ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran'}</span>
              </button>

              <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                <button
                  type="button"
                  onClick={() => openModal('login')}
                  className={`font-bold underline underline-offset-4 cursor-pointer ${sheetMutedTone} hover:text-white`}
                >
                  Sudah punya akun? Log in
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className={`font-semibold inline-flex items-center gap-1 cursor-pointer ${sheetMutedTone} hover:text-white`}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Tutup</span>
                </button>
              </div>
            </form>
          )}

          {sheetView === 'demo' && (
            <div className="space-y-2.5">
              {error && (
                <div className="text-xs font-semibold text-[#FCA5A5] bg-[#EF4444]/15 rounded-xl px-3.5 py-2.5 border border-[#EF4444]/35">
                  {error}
                </div>
              )}

              {pendingDemoFieldRole ? (
                <div className="rounded-2xl border border-white/14 bg-white/6 p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[#F8FAFC]">
                        Sebagai apa Anda hari ini?
                      </p>
                      <p className="text-[11px] text-slate-300/80 mt-0.5">
                        Akun lapangan dipilih ({ROLE_LABELS[pendingDemoFieldRole]}). Tentukan tugas aktif hari ini:
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingDemoFieldRole(null)}
                      className="text-[11px] font-bold text-slate-300 hover:text-white underline cursor-pointer shrink-0"
                    >
                      Kembali
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {DAILY_FIELD_ROLES.map((r) => {
                      const active = selectedDailyRole === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setSelectedDailyRole(r)}
                          className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-bold border cursor-pointer transition-colors ${
                            active
                              ? 'btn-silver-neu-3d border-white/40 text-[#F8FAFC]'
                              : 'border-white/12 bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          {DAILY_FIELD_ROLE_LABELS[r]}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[10px] text-slate-400">
                    Absensi Harian GPS, Uang Makan &amp; Slip Gaji Bulanan tetap tersedia.
                  </p>

                  <button
                    type="button"
                    disabled={demoLoadingRole !== null}
                    onClick={() => handleDemoLogin(pendingDemoFieldRole, selectedDailyRole)}
                    className="btn-login-tactile-3d w-full h-10 rounded-xl font-display font-extrabold text-xs tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {demoLoadingRole !== null ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    <span>
                      Masuk sebagai {DAILY_FIELD_ROLE_LABELS[selectedDailyRole]}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {DEMO_ROLES.map((item) => {
                    const Icon = item.icon;
                    const isBusy = demoLoadingRole === item.role;
                    const isField = isFieldWorkerRole(item.role);
                    return (
                      <button
                        key={item.role}
                        type="button"
                        disabled={loading || demoLoadingRole !== null}
                        onClick={() => handleDemoLogin(item.role)}
                        className="min-h-[50px] rounded-2xl border border-white/12 bg-white/6 hover:bg-white/12 px-3.5 py-2 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white border border-slate-400/30"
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
                            <p className={`text-xs font-extrabold truncate ${sheetLabelTone}`}>
                              {item.title}
                            </p>
                            <p className={`text-[11px] truncate ${sheetMutedTone}`}>
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        {isField && (
                          <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
                            Pilih Tugas
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
        </>
      )}
    </div>
  );
};
