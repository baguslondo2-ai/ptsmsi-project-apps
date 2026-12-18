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
    <div className="w-full max-w-3xl silver-frame-3d">
      <div className="neu-surface p-5 sm:p-7 space-y-6">
        <div className="fanta-banner-3d p-5 sm:p-6 flex flex-col items-center text-center space-y-3">
          <div className="bg-[radial-gradient(circle,rgba(226,232,240,0.16)_0%,#090A0D_82%)] p-2.5 rounded-2xl shadow-[0_12px_24px_-6px_rgba(0,0,0,0.85)] border border-slate-200/35">
            <img
              src={COMPANY_LOGO_URL}
              alt="Logo PT SMSI"
              referrerPolicy="no-referrer"
              className="h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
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

    // Fallback timeout pengaman agar transisi cepat (< 1.5s) dan tidak pernah macet
    if (stage === 'curtain_in') {
      const timer = window.setTimeout(() => safeAdvance('curtain_in', 'loading_ring'), 400);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'loading_ring') {
      const timer = window.setTimeout(() => safeAdvance('loading_ring', 'split_flight'), 600);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'split_flight') {
      const nextStage: LoginTransitionStage = isDesktop ? 'circle_reveal' : 'idle';
      const delay = isDesktop ? 480 : 380;
      const timer = window.setTimeout(() => safeAdvance('split_flight', nextStage), delay);
      return () => window.clearTimeout(timer);
    }

    if (stage === 'circle_reveal') {
      const timer = window.setTimeout(() => safeAdvance('circle_reveal', 'idle'), 480);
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
      {/* TAHAP 1: SPLIT CURTAIN OPEN (Dashboard Login Terbelah di Tengah 0.35s) */}
      {stage === 'curtain_in' && (
        <>
          <motion.div
            initial={{ x: '0%' }}
            animate={{ x: '-100%' }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: 'transform' }}
            className="fixed top-0 bottom-0 left-0 w-1/2 overflow-hidden z-[66] border-r border-slate-300/20 shadow-[8px_0_24px_rgba(0,0,0,0.6)]"
          >
            <div className="w-screen h-screen">
              <LoginSplitVisual />
            </div>
          </motion.div>

          <motion.div
            initial={{ x: '0%' }}
            animate={{ x: '100%' }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: 'transform' }}
            className="fixed top-0 bottom-0 right-0 w-1/2 overflow-hidden z-[66] border-l border-slate-300/20 shadow-[-8px_0_24px_rgba(0,0,0,0.6)]"
          >
            <div className="w-screen h-screen -translate-x-1/2">
              <LoginSplitVisual />
            </div>
          </motion.div>
        </>
      )}

      {/* TAHAP 2 & TAHAP 4: DUA TIRAI FANTA BLACK METALIK BERAKSEN SILVER (Menutup 0.35s lalu Terbelah 0.35s) */}
      {showCurtains && (
        <>
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: isCurtainClosed ? '0%' : '-100%' }}
            transition={
              isCurtainClosed
                ? { duration: 0.35, delay: 0, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
            }
            onAnimationComplete={() => {
              if (stage === 'curtain_in') {
                safeAdvance('curtain_in', 'loading_ring');
              } else if (stage === 'split_flight' && !isDesktop) {
                safeAdvance('split_flight', 'idle');
              }
            }}
            className="fixed top-0 bottom-0 left-0 w-1/2 z-[67] border-r border-slate-300/40"
            style={{
              background: 'linear-gradient(135deg, #181B24 0%, #08080A 100%)',
              boxShadow:
                '16px 0 36px rgba(0, 0, 0, 0.85), inset -12px 0 28px rgba(0, 0, 0, 0.55)',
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
                ? { duration: 0.35, delay: 0, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
            }
            className="fixed top-0 bottom-0 right-0 w-1/2 z-[67] border-l border-slate-300/40"
            style={{
              background: 'linear-gradient(225deg, #181B24 0%, #08080A 100%)',
              boxShadow:
                '-16px 0 36px rgba(0, 0, 0, 0.85), inset 12px 0 28px rgba(0, 0, 0, 0.55)',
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
              ? { duration: 0.18, ease: 'easeOut' }
              : !isDesktop
                ? { duration: 0.2, ease: 'easeOut' }
                : stage === 'split_flight'
                  ? { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                  : { duration: 0.18, ease: 'easeOut' }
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
                opacity: { duration: 0.16 },
                rotate: { duration: 0.55, ease: 'linear' },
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
                stroke="rgba(226, 232, 240, 0.18)"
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
                transition={{ duration: 0.55, ease: [0.4, 0, 0.2, 1] }}
                onAnimationComplete={() => {
                  if (stage === 'loading_ring') {
                    safeAdvance('loading_ring', 'split_flight');
                  }
                }}
              />
            </motion.svg>

            <div className="w-24 h-24 rounded-full bg-[radial-gradient(circle,rgba(226,232,240,0.18)_0%,#090A0D_82%)] p-2.5 flex items-center justify-center border border-slate-200/45 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.85)]">
              <img
                src={COMPANY_LOGO_URL}
                alt="Logo PT SMSI"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
