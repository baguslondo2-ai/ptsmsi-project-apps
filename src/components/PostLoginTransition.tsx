import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { COMPANY_LOGO_URL } from '../utils/format';

export type LoginTransitionStage =
  | 'idle'
  | 'login_split'
  | 'curtain_close'
  | 'loading_ring'
  | 'split_flight'
  | 'circle_reveal';

export interface LogoFlightTarget {
  deltaX: number;
  deltaY: number;
  originX: number;
  originY: number;
  scale: number;
}

export function measureNavbarLogoTarget(): LogoFlightTarget {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const isDesktop = vw >= 768;

  const selector = isDesktop
    ? '[data-smsi-nav-logo="desktop"]'
    : '[data-smsi-nav-logo="mobile"]';

  const el =
    typeof document !== 'undefined'
      ? (document.querySelector(selector) as HTMLElement | null)
      : null;

  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return {
        deltaX: Math.round(cx - vw / 2),
        deltaY: Math.round(cy - vh / 2),
        originX: Math.round(cx),
        originY: Math.round(cy),
        scale: isDesktop ? 0.42 : 0.52,
      };
    }
  }

  if (isDesktop) {
    const originX = 48;
    const originY = Math.round(vh / 2 - 180);
    return {
      deltaX: originX - Math.round(vw / 2),
      deltaY: originY - Math.round(vh / 2),
      originX,
      originY,
      scale: 0.42,
    };
  }

  const originX = Math.round(vw / 2);
  const originY = Math.round(vh - 44);
  return {
    deltaX: 0,
    deltaY: originY - Math.round(vh / 2),
    originX,
    originY,
    scale: 0.52,
  };
}

/**
 * Snapshot visual simetris dari Halaman Login untuk efek Split Open Slow-Mo (Tahap 1).
 */
const LoginSplitVisual: React.FC = () => (
  <div className="w-screen h-screen bg-architectural-canvas flex flex-col items-center justify-center p-4 sm:p-6">
    <div className="w-full max-w-3xl silver-frame-3d">
      <div className="neu-surface p-5 sm:p-7 space-y-6">
        <div className="fanta-banner-3d p-5 sm:p-6 flex flex-col items-center text-center space-y-3">
          <div className="header-logo-pod p-2.5 rounded-2xl shadow-[0_12px_24px_-6px_rgba(0,0,0,0.45)] border border-slate-200/35">
            <img
              src={COMPANY_LOGO_URL}
              alt="Logo PT SMSI"
              referrerPolicy="no-referrer"
              className="h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
            />
          </div>
          <div className="space-y-1">
            <p className="text-lg sm:text-xl font-bold text-white tracking-tight">
              PT Sentosa Makmur Sejahtera Indonesia (PT SMSI)
            </p>
            <p className="text-xs sm:text-sm text-[#94A3B8] font-medium">
              Sistem Manajemen Keuangan &amp; Operasional Vendor Jaringan PLN
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="h-11 rounded-xl neu-inset" />
          <div className="h-11 rounded-xl neu-inset" />
          <div className="h-12 rounded-xl btn-silver-neu-3d flex items-center justify-center text-sm font-extrabold">
            Membuka Ruang Kerja...
          </div>
        </div>
      </div>
    </div>
  </div>
);

interface PostLoginTransitionProps {
  stage: LoginTransitionStage;
  target: LogoFlightTarget;
  isDesktop: boolean;
  onAdvanceStage: (next: LoginTransitionStage) => void;
}

const RING_RADIUS = 52;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SLOW_MO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const LIQUID_RING_EASE: [number, number, number, number] = [0.42, 0, 0.58, 1];
const LOADING_RING_DURATION_SEC = 2.6;
const SPLIT_FLIGHT_DURATION_SEC = 1.85;

export const PostLoginTransition: React.FC<PostLoginTransitionProps> = ({
  stage,
  target,
  isDesktop,
  onAdvanceStage,
}) => {
  const advancedStageRef = useRef<LoginTransitionStage>('idle');
  const onAdvanceStageRef = useRef(onAdvanceStage);
  onAdvanceStageRef.current = onAdvanceStage;

  const safeAdvance = (expectedCurrent: LoginTransitionStage, next: LoginTransitionStage) => {
    if (stage !== expectedCurrent) return;
    if (advancedStageRef.current === next) return;
    advancedStageRef.current = next;
    onAdvanceStageRef.current(next);
  };

  useEffect(() => {
    if (stage === 'idle') {
      advancedStageRef.current = 'idle';
      return;
    }

    // Fallback timers sedikit lebih panjang dari durasi animasi slow-mo agar tidak pernah macet
    if (stage === 'login_split') {
      const timer = window.setTimeout(() => safeAdvance('login_split', 'curtain_close'), 1100);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'curtain_close') {
      const timer = window.setTimeout(() => safeAdvance('curtain_close', 'loading_ring'), 1050);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'loading_ring') {
      const timer = window.setTimeout(
        () => safeAdvance('loading_ring', 'split_flight'),
        LOADING_RING_DURATION_SEC * 1000 + 220
      );
      return () => window.clearTimeout(timer);
    }

    if (stage === 'split_flight') {
      const timer = window.setTimeout(
        () => safeAdvance('split_flight', 'circle_reveal'),
        SPLIT_FLIGHT_DURATION_SEC * 1000 + 200
      );
      return () => window.clearTimeout(timer);
    }

    if (stage === 'circle_reveal') {
      const timer = window.setTimeout(() => safeAdvance('circle_reveal', 'idle'), 1350);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, isDesktop]);

  const pleatOverlay = useMemo(
    () =>
      'repeating-linear-gradient(90deg, rgba(226,232,240,0.06) 0px, rgba(226,232,240,0.06) 10px, transparent 10px, transparent 48px)',
    []
  );

  if (stage === 'idle') return null;

  const isCurtainClosed = stage === 'curtain_close' || stage === 'loading_ring';
  const showCurtains =
    stage === 'curtain_close' || stage === 'loading_ring' || stage === 'split_flight';
  const showFlyingLogo =
    stage === 'loading_ring' || stage === 'split_flight' || stage === 'circle_reveal';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[65] pointer-events-none overflow-hidden select-none no-print"
    >
      {/* TAHAP 1: SPLIT CURTAIN OPEN (Halaman Login Terbelah Perlahan 0.95s) */}
      {stage === 'login_split' && (
        <>
          <motion.div
            initial={{ x: '0%' }}
            animate={{ x: '-100%' }}
            transition={{ duration: 0.95, ease: SLOW_MO_EASE }}
            onAnimationComplete={() => safeAdvance('login_split', 'curtain_close')}
            style={{ willChange: 'transform' }}
            className="fixed top-0 bottom-0 left-0 w-1/2 overflow-hidden z-[66] border-r border-slate-300/25 shadow-[8px_0_24px_rgba(0,0,0,0.55)]"
          >
            <div className="w-screen h-screen">
              <LoginSplitVisual />
            </div>
          </motion.div>

          <motion.div
            initial={{ x: '0%' }}
            animate={{ x: '100%' }}
            transition={{ duration: 0.95, ease: SLOW_MO_EASE }}
            style={{ willChange: 'transform' }}
            className="fixed top-0 bottom-0 right-0 w-1/2 overflow-hidden z-[66] border-l border-slate-300/25 shadow-[-8px_0_24px_rgba(0,0,0,0.55)]"
          >
            <div className="w-screen h-screen -translate-x-1/2">
              <LoginSplitVisual />
            </div>
          </motion.div>
        </>
      )}

      {/* TAHAP 2 (Menutup 0.9s) & TAHAP 4 (Membuka Kembali 1.45s): DUA TIRAI HITAM-PERAK METALIK */}
      {showCurtains && (
        <>
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: isCurtainClosed ? '0%' : '-100%' }}
            transition={
              isCurtainClosed
                ? { duration: 0.9, ease: SLOW_MO_EASE }
                : { duration: SPLIT_FLIGHT_DURATION_SEC, ease: SLOW_MO_EASE }
            }
            onAnimationComplete={() => {
              if (stage === 'curtain_close') {
                safeAdvance('curtain_close', 'loading_ring');
              }
            }}
            className="fixed top-0 bottom-0 left-0 w-1/2 z-[67] border-r border-slate-300/45"
            style={{
              background: 'linear-gradient(135deg, #1E212B 0%, #07080B 60%, #14161D 100%)',
              boxShadow:
                '18px 0 42px rgba(0, 0, 0, 0.85), inset -12px 0 28px rgba(0, 0, 0, 0.55)',
              willChange: 'transform',
            }}
          >
            <div className="absolute inset-0" style={{ backgroundImage: pleatOverlay }} />
          </motion.div>

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: isCurtainClosed ? '0%' : '100%' }}
            transition={
              isCurtainClosed
                ? { duration: 0.9, ease: SLOW_MO_EASE }
                : { duration: SPLIT_FLIGHT_DURATION_SEC, ease: SLOW_MO_EASE }
            }
            className="fixed top-0 bottom-0 right-0 w-1/2 z-[67] border-l border-slate-300/45"
            style={{
              background: 'linear-gradient(225deg, #1E212B 0%, #07080B 60%, #14161D 100%)',
              boxShadow:
                '-18px 0 42px rgba(0, 0, 0, 0.85), inset 12px 0 28px rgba(0, 0, 0, 0.55)',
              willChange: 'transform',
            }}
          >
            <div className="absolute inset-0" style={{ backgroundImage: pleatOverlay }} />
          </motion.div>
        </>
      )}

      {/* TAHAP 3 (1.5s Cincin Perak Berputar + Glow Berdenyut) & TAHAP 4 (1.45s Logo Slow-Mo Flight ke Navbar) */}
      {showFlyingLogo && (
        <motion.div
          initial={{ x: 0, y: 0, scale: 0.86, opacity: 0 }}
          animate={
            stage === 'loading_ring'
              ? { x: 0, y: 0, scale: 1, opacity: 1 }
              : stage === 'split_flight'
                ? {
                    x: target.deltaX,
                    y: target.deltaY,
                    scale: target.scale,
                    opacity: 1,
                  }
                : {
                    x: target.deltaX,
                    y: target.deltaY,
                    scale: target.scale,
                    opacity: 0,
                  }
          }
          transition={
            stage === 'loading_ring'
              ? { duration: 0.45, ease: SLOW_MO_EASE }
              : stage === 'split_flight'
                ? { duration: SPLIT_FLIGHT_DURATION_SEC, ease: SLOW_MO_EASE }
                : { duration: 0.4, ease: SLOW_MO_EASE }
          }
          onAnimationComplete={() => {
            if (stage === 'split_flight') {
              safeAdvance('split_flight', 'circle_reveal');
            }
          }}
          style={{ willChange: 'transform, opacity' }}
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[68] flex items-center justify-center"
        >
          <div className="relative w-40 h-40 flex items-center justify-center">
            <motion.svg
              viewBox="0 0 120 120"
              className="absolute inset-0 w-full h-full -rotate-90"
              animate={{
                opacity: stage === 'loading_ring' ? 1 : 0,
                rotate: stage === 'loading_ring' ? 360 : 420,
              }}
              transition={{
                opacity: { duration: 0.35, ease: SLOW_MO_EASE },
                rotate: { duration: LOADING_RING_DURATION_SEC, ease: 'linear' },
              }}
            >
              <defs>
                <linearGradient id="smsiRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#CBD5E1" />
                  <stop offset="100%" stopColor="#64748B" />
                </linearGradient>
              </defs>
              <circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(226, 232, 240, 0.2)"
                strokeWidth="4.5"
              />
              <motion.circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                stroke="url(#smsiRingGrad)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                initial={{ strokeDashoffset: RING_CIRCUMFERENCE }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: LOADING_RING_DURATION_SEC, ease: LIQUID_RING_EASE }}
                onAnimationComplete={() => {
                  if (stage === 'loading_ring') {
                    safeAdvance('loading_ring', 'split_flight');
                  }
                }}
              />
            </motion.svg>

            <div className="smsi-logo-pulse-glow relative w-24 h-24 rounded-full bg-[radial-gradient(circle,rgba(226,232,240,0.22)_0%,#090A0D_82%)] overflow-hidden flex items-center justify-center border border-slate-200/55">
              {/* Siluet redup */}
              <div className="absolute inset-0 p-2.5 flex items-center justify-center opacity-25 grayscale">
                <img
                  src={COMPANY_LOGO_URL}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              {/* Liquid Fill Logo rising smoothly */}
              <motion.div
                initial={{ clipPath: 'inset(100% 0% 0% 0%)' }}
                animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
                transition={{ duration: LOADING_RING_DURATION_SEC, ease: LIQUID_RING_EASE }}
                style={{ willChange: 'clip-path' }}
                className="relative w-full h-full p-2.5 flex items-center justify-center"
              >
                <img
                  src={COMPANY_LOGO_URL}
                  alt="Logo PT SMSI"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
                />
              </motion.div>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
