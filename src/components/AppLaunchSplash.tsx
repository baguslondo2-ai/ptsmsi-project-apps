import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface AppLaunchSplashProps {
  onStartCrossFade: () => void;
  onComplete: () => void;
}

const WHITE_FILL_DURATION_SEC = 2.0; // 1.8s - 2.2s smooth left-to-right white fill
const HOLD_FULL_MS = 300; // jeda singkat ~0.3s setelah teks penuh putih solid
const CURTAIN_LIFT_DURATION_SEC = 1.0; // 0.9s - 1.1s smooth curtain lift
const FILL_EASE: [number, number, number, number] = [0.42, 0, 0.58, 1];
const CURTAIN_EASE: [number, number, number, number] = [0.76, 0, 0.24, 1];

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  onStartCrossFade,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [exiting, setExiting] = useState(false);
  const [filled, setFilled] = useState(Boolean(prefersReducedMotion));

  const startedCrossFadeRef = useRef(false);
  const completedRef = useRef(false);

  const triggerLift = () => {
    if (!startedCrossFadeRef.current) {
      startedCrossFadeRef.current = true;
      setExiting(true);
      onStartCrossFade();
    }
  };

  useEffect(() => {
    if (prefersReducedMotion) {
      setFilled(true);
      const tExit = window.setTimeout(triggerLift, 160);
      const tFallback = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, 650);
      return () => {
        window.clearTimeout(tExit);
        window.clearTimeout(tFallback);
      };
    }

    const tGlow = window.setTimeout(() => {
      setFilled(true);
    }, WHITE_FILL_DURATION_SEC * 1000);

    const tExit = window.setTimeout(
      triggerLift,
      WHITE_FILL_DURATION_SEC * 1000 + HOLD_FULL_MS
    );

    const tFallback = window.setTimeout(
      () => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      },
      (WHITE_FILL_DURATION_SEC + CURTAIN_LIFT_DURATION_SEC) * 1000 + HOLD_FULL_MS + 350
    );

    return () => {
      window.clearTimeout(tGlow);
      window.clearTimeout(tExit);
      window.clearTimeout(tFallback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefersReducedMotion]);

  return (
    <motion.div
      initial={{ y: '0%' }}
      animate={exiting ? { y: '-100%' } : { y: '0%' }}
      transition={{
        duration: prefersReducedMotion ? 0.25 : CURTAIN_LIFT_DURATION_SEC,
        ease: CURTAIN_EASE,
      }}
      onAnimationComplete={() => {
        if (exiting && !completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }}
      style={{
        willChange: 'transform',
        backfaceVisibility: 'hidden',
        backgroundColor: '#070709',
        backgroundImage:
          'radial-gradient(ellipse 68% 54% at 50% 48%, rgba(255, 255, 255, 0.055) 0%, rgba(148, 163, 184, 0.018) 42%, transparent 74%), linear-gradient(180deg, #09090D 0%, #070709 55%, #040406 100%)',
      }}
      className="fixed inset-0 w-screen h-screen z-[70] flex flex-col items-center justify-center px-6 select-none overflow-hidden"
      aria-label="Memuat Aplikasi PT Sentosa Makmur Sejahtera Indonesia"
    >
      {/* Tekstur garis grid futuristik sangat tipis */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255, 255, 255, 0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.025) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      {/* Tipografi Murni Bertingkat (2 Baris) dengan Animasi Smooth White Fill */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center justify-center text-center"
      >
        <div className="relative inline-flex flex-col items-center gap-2 sm:gap-3">
          {/* Lapisan dasar redup */}
          <div className="flex flex-col items-center gap-2 sm:gap-3" aria-hidden="true">
            <span className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] font-extrabold uppercase text-[clamp(1.25rem,5.4vw,2.85rem)] leading-none tracking-[0.22em] sm:tracking-[0.28em] text-white/15 whitespace-nowrap pl-[0.22em] sm:pl-[0.28em]">
              PT SANTOSA MAKMUR
            </span>
            <span className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] font-medium uppercase text-[clamp(0.72rem,2.6vw,1.2rem)] leading-none tracking-[0.34em] sm:tracking-[0.44em] text-white/15 whitespace-nowrap pl-[0.34em] sm:pl-[0.44em]">
              SEJAHTERA INDONESIA
            </span>
          </div>

          {/* Lapisan pengisian putih terang solid menyapu halus kiri -> kanan */}
          <motion.div
            initial={{
              clipPath: prefersReducedMotion
                ? 'inset(0% 0% 0% 0%)'
                : 'inset(0% 100% 0% 0%)',
            }}
            animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
            transition={{
              duration: prefersReducedMotion ? 0.15 : WHITE_FILL_DURATION_SEC,
              ease: FILL_EASE,
            }}
            style={{
              willChange: 'clip-path',
              textShadow: filled
                ? '0 0 22px rgba(255, 255, 255, 0.42), 0 0 46px rgba(255, 255, 255, 0.18)'
                : '0 0 14px rgba(255, 255, 255, 0.2)',
              transition: 'text-shadow 0.35s ease',
            }}
            className="absolute inset-0 flex flex-col items-center gap-2 sm:gap-3"
          >
            <h1 className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] font-extrabold uppercase text-[clamp(1.25rem,5.4vw,2.85rem)] leading-none tracking-[0.22em] sm:tracking-[0.28em] text-white whitespace-nowrap pl-[0.22em] sm:pl-[0.28em]">
              PT SANTOSA MAKMUR
            </h1>
            <p className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] font-medium uppercase text-[clamp(0.72rem,2.6vw,1.2rem)] leading-none tracking-[0.34em] sm:tracking-[0.44em] text-white whitespace-nowrap pl-[0.34em] sm:pl-[0.44em]">
              SEJAHTERA INDONESIA
            </p>
          </motion.div>
        </div>

        {/* Garis aksen tipis di bawah tipografi yang ikut terisi halus */}
        <div className="mt-5 sm:mt-6 w-28 sm:w-40 h-px bg-white/10 overflow-hidden rounded-full">
          <motion.div
            initial={{ scaleX: prefersReducedMotion ? 1 : 0 }}
            animate={{ scaleX: 1 }}
            transition={{
              duration: prefersReducedMotion ? 0.15 : WHITE_FILL_DURATION_SEC,
              ease: FILL_EASE,
            }}
            style={{ transformOrigin: 'left center', willChange: 'transform' }}
            className="w-full h-full bg-gradient-to-r from-white/30 via-white to-white/90"
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
