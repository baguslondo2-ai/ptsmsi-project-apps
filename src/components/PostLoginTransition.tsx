import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { COMPANY_LOGO_URL } from '../utils/format';

export type LoginTransitionStage =
  | 'idle'
  | 'curtain_in'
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

  // Fallback presisi: Desktop left 48px, Mobile left 50% bottom 44px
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
 * Snapshot visual simetris dari Halaman Login untuk efek Split Curtain Open (Tahap 1).
 */
const LoginSplitVisual: React.FC = () => (
  <div className="w-screen h-screen bg-architectural-canvas flex flex-col items-center justify-center p-4 sm:p-6">
    <div className="w-full max-w-3xl maroon-frame-3d">
      <div className="neu-surface p-5 sm:p-7 space-y-6">
        <div className="maroon-banner-3d p-5 sm:p-6 flex flex-col items-center text-center space-y-3">
          <div className="bg-[#F8FAFC] p-2.5 rounded-2xl shadow-[0_8px_18px_-4px_rgba(15,23,42,0.35)] border border-[#CBD5E1]">
            <img
              src={COMPANY_LOGO_URL}
              alt="Logo PT SMSI"
              referrerPolicy="no-referrer"
              className="h-20 w-20 object-contain"
            />
          </div>
          <div className="space-y-1">
            <p className="text-lg sm:text-xl font-bold text-white tracking-tight">
              PT SMSI — Sistem Manajemen Keuangan &amp; Operasional
            </p>
            <p className="text-xs sm:text-sm text-red-100/90 font-medium">
              Vendor Jaringan PLN · Portal Terintegrasi &amp; Kontrol Akses RBAC
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="h-11 rounded-xl neu-inset" />
          <div className="h-11 rounded-xl neu-inset" />
          <div className="h-12 rounded-xl btn-maroon-3d flex items-center justify-center text-sm font-bold text-white">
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

    // Fallback timeout pengaman agar transisi tidak pernah macet
    if (stage === 'curtain_in') {
      const timer = window.setTimeout(() => safeAdvance('curtain_in', 'loading_ring'), 780);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'loading_ring') {
      const timer = window.setTimeout(() => safeAdvance('loading_ring', 'split_flight'), 1480);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'split_flight') {
      const nextStage: LoginTransitionStage = isDesktop ? 'circle_reveal' : 'idle';
      const delay = isDesktop ? 1420 : 1020;
      const timer = window.setTimeout(() => safeAdvance('split_flight', nextStage), delay);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'circle_reveal') {
      const timer = window.setTimeout(() => safeAdvance('circle_reveal', 'idle'), 1360);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, isDesktop]);

  const pleatOverlay = useMemo(
    () =>
      'repeating-linear-gradient(90deg, rgba(15,23,42,0.22) 0px, rgba(15,23,42,0.22) 12px, transparent 12px, transparent 46px)',
    []
  );

  if (stage === 'idle') return null;

  const isCurtainClosed = stage === 'curtain_in' || stage === 'loading_ring';
  const showCurtains =
    stage === 'curtain_in' || stage === 'loading_ring' || stage === 'split_flight';
  const showFlyingLogo = isDesktop
    ? stage === 'loading_ring' || stage === 'split_flight' || stage === 'circle_reveal'
    : stage === 'loading_ring' || stage === 'split_flight';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[65] pointer-events-none overflow-hidden select-none no-print"
    >
      {/* TAHAP 1: SPLIT CURTAIN OPEN (Dashboard Login Terbelah di Tengah) */}
      {stage === 'curtain_in' && (
        <>
          <motion.div
            initial={{ x: '0%' }}
            animate={{ x: '-100%' }}
            transition={{ duration: 0.65, ease: [0.76, 0, 0.24, 1] }}
            style={{ willChange: 'transform' }}
            className="fixed top-0 bottom-0 left-0 w-1/2 overflow-hidden z-[66] border-r border-slate-900/20 shadow-[8px_0_24px_rgba(15,23,42,0.3)]"
          >
            <div className="w-screen h-screen">
              <LoginSplitVisual />
            </div>
          </motion.div>

          <motion.div
            initial={{ x: '0%' }}
            animate={{ x: '100%' }}
            transition={{ duration: 0.65, ease: [0.76, 0, 0.24, 1] }}
            style={{ willChange: 'transform' }}
            className="fixed top-0 bottom-0 right-0 w-1/2 overflow-hidden z-[66] border-l border-slate-900/20 shadow-[-8px_0_24px_rgba(15,23,42,0.3)]"
          >
            <div className="w-screen h-screen -translate-x-1/2">
              <LoginSplitVisual />
            </div>
          </motion.div>
        </>
      )}

      {/* TAHAP 2 & TAHAP 4: DUA TIRAI MERAH MAROON 3D (Menutup 0.6s lalu Terbelah 1.1s) */}
      {showCurtains && (
        <>
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: isCurtainClosed ? '0%' : '-100%' }}
            transition={
              isCurtainClosed
                ? { duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }
                : { duration: isDesktop ? 1.1 : 0.92, ease: [0.65, 0, 0.35, 1] }
            }
            onAnimationComplete={() => {
              if (stage === 'curtain_in') {
                safeAdvance('curtain_in', 'loading_ring');
              } else if (stage === 'split_flight' && !isDesktop) {
                safeAdvance('split_flight', 'idle');
              }
            }}
            className="fixed top-0 bottom-0 left-0 w-1/2 z-[67]"
            style={{
              background: 'linear-gradient(135deg, #7A0000 0%, #3A0000 100%)',
              boxShadow:
                '16px 0 36px rgba(15, 23, 42, 0.65), inset -12px 0 28px rgba(15, 23, 42, 0.45)',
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
                ? { duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }
                : { duration: isDesktop ? 1.1 : 0.92, ease: [0.65, 0, 0.35, 1] }
            }
            className="fixed top-0 bottom-0 right-0 w-1/2 z-[67]"
            style={{
              background: 'linear-gradient(225deg, #7A0000 0%, #3A0000 100%)',
              boxShadow:
                '-16px 0 36px rgba(15, 23, 42, 0.65), inset 12px 0 28px rgba(15, 23, 42, 0.45)',
              willChange: 'transform',
            }}
          >
            <div className="absolute inset-0" style={{ backgroundImage: pleatOverlay }} />
          </motion.div>
        </>
      )}

      {/* TAHAP 3 & TAHAP 4: PROGRESS RING TANPA ANGKA + LOGO SLOW-MO FLIGHT (DESKTOP ONLY) */}
      {showFlyingLogo && (
        <motion.div
          initial={{ x: 0, y: 0, scale: 0.85, opacity: 0 }}
          animate={
            stage === 'loading_ring'
              ? { x: 0, y: 0, scale: 1, opacity: 1 }
              : !isDesktop
                ? { x: 0, y: 0, scale: 0.88, opacity: 0 }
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
              ? { duration: 0.28, ease: 'easeOut' }
              : !isDesktop
                ? { duration: 0.28, ease: 'easeOut' }
                : stage === 'split_flight'
                  ? { duration: 1.35, ease: [0.16, 1, 0.3, 1] }
                  : { duration: 0.25, ease: 'easeOut' }
          }
          onAnimationComplete={() => {
            if (stage === 'split_flight' && isDesktop) {
              safeAdvance('split_flight', 'circle_reveal');
            }
          }}
          style={{ willChange: 'transform, opacity' }}
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[68] flex items-center justify-center"
        >
          <div className="relative w-36 h-36 flex items-center justify-center">
            <motion.svg
              viewBox="0 0 120 120"
              className="absolute inset-0 w-full h-full -rotate-90"
              animate={{
                opacity: stage === 'loading_ring' ? 1 : 0,
                rotate: stage === 'loading_ring' ? 270 : 360,
              }}
              transition={{
                opacity: { duration: 0.22 },
                rotate: { duration: 1.4, ease: 'linear' },
              }}
            >
              <defs>
                <linearGradient id="smsiRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FDE68A" />
                  <stop offset="55%" stopColor="#F8FAFC" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
              </defs>
              <circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(253, 230, 138, 0.16)"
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
                transition={{ duration: 1.4, ease: [0.4, 0, 0.2, 1] }}
                onAnimationComplete={() => {
                  if (stage === 'loading_ring') {
                    safeAdvance('loading_ring', 'split_flight');
                  }
                }}
              />
            </motion.svg>

            <div className="w-24 h-24 rounded-full bg-[#F8FAFC] p-2.5 flex items-center justify-center border border-[#CBD5E1] shadow-[0_12px_24px_-6px_rgba(15,23,42,0.45)]">
              <img
                src={COMPANY_LOGO_URL}
                alt="Logo PT SMSI"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
