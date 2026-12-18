import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { COMPANY_FULL_NAME, COMPANY_LOGO_URL } from '../utils/format';

interface AppLaunchSplashProps {
  onStartCrossFade: () => void;
  onComplete: () => void;
}

const RING_RADIUS = 66;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const LIQUID_FILL_DURATION_SEC = 2.75; // 2.5s - 3.0s slow-motion liquid fill & ring
const HOLD_FULL_MS = 180; // jeda halus agar kondisi 100% penuh terbaca jelas sebelum tirai naik
const CURTAIN_LIFT_DURATION_SEC = 1.9; // 1.8s - 2.0s smooth slow-motion curtain lift
const EASE_IN_OUT_CURVE: [number, number, number, number] = [0.42, 0, 0.58, 1];
const CURTAIN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  onStartCrossFade,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [exiting, setExiting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [percent, setPercent] = useState(prefersReducedMotion ? 100 : 0);

  const progressMotion = useMotionValue(prefersReducedMotion ? 100 : 0);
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
      setPercent(100);
      const tExit = window.setTimeout(triggerLift, 160);
      const tFallback = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, 600);
      return () => {
        window.clearTimeout(tExit);
        window.clearTimeout(tFallback);
      };
    }

    const controls = animate(progressMotion, 100, {
      duration: LIQUID_FILL_DURATION_SEC,
      ease: EASE_IN_OUT_CURVE,
      onUpdate: (latest) => {
        setPercent(Math.min(100, Math.round(latest)));
      },
    });

    const tExit = window.setTimeout(
      triggerLift,
      LIQUID_FILL_DURATION_SEC * 1000 + HOLD_FULL_MS
    );

    const tFallback = window.setTimeout(
      () => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      },
      (LIQUID_FILL_DURATION_SEC + CURTAIN_LIFT_DURATION_SEC) * 1000 + HOLD_FULL_MS + 400
    );

    return () => {
      controls.stop();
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
      style={{ willChange: 'transform', backfaceVisibility: 'hidden' }}
      className="fixed inset-0 z-[70] bg-[#050507] flex flex-col items-center justify-center px-6 select-none overflow-hidden"
      aria-label="Memuat Aplikasi PT SMSI"
    >
      {/* Sorotan radial perak halus di tengah layar pembuka */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(226, 232, 240, 0.11) 0%, rgba(148, 163, 184, 0.03) 38%, transparent 70%)',
        }}
      />

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: CURTAIN_EASE }}
        className="relative flex flex-col items-center text-center gap-6"
      >
        {/* Loading Ring + Logo PT SMSI dengan Efek Liquid Fill Slow-Motion */}
        <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
          {/* Outer Circular Loading Ring (2.75s ease-in-out) */}
          <svg
            viewBox="0 0 150 150"
            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="splashLiquidRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#64748B" />
              </linearGradient>
            </defs>
            <circle
              cx="75"
              cy="75"
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(226, 232, 240, 0.14)"
              strokeWidth="3.5"
            />
            <motion.circle
              cx="75"
              cy="75"
              r={RING_RADIUS}
              fill="none"
              stroke="url(#splashLiquidRingGrad)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              initial={{ strokeDashoffset: prefersReducedMotion ? 0 : RING_CIRCUMFERENCE }}
              animate={{ strokeDashoffset: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0.2 : LIQUID_FILL_DURATION_SEC,
                ease: EASE_IN_OUT_CURVE,
              }}
            />
          </svg>

          {/* Pod Logo dengan efek Liquid Fill naik dari bawah ke atas */}
          <div
            className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden border border-slate-400/25 flex items-center justify-center"
            style={{
              background: 'radial-gradient(circle at 50% 42%, #1A1D26 0%, #090A0D 82%)',
              boxShadow:
                '0 22px 46px -10px rgba(0, 0, 0, 0.92), inset 0 1px 1px rgba(255,255,255,0.2)',
            }}
          >
            {/* Base silhouette logo (redup sebelum terisi) */}
            <div className="absolute inset-0 p-3.5 flex items-center justify-center opacity-22 grayscale">
              {logoFailed ? (
                <span className="font-display font-extrabold text-xl text-slate-300 tracking-wider">
                  SMSI
                </span>
              ) : (
                <img
                  src={COMPANY_LOGO_URL}
                  alt={`Logo Resmi ${COMPANY_FULL_NAME}`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain"
                />
              )}
            </div>

            {/* Lapisan Liquid Fill naik perlahan (clip-path GPU-friendly) */}
            <motion.div
              initial={{
                clipPath: prefersReducedMotion
                  ? 'inset(0% 0% 0% 0%)'
                  : 'inset(100% 0% 0% 0%)',
              }}
              animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
              transition={{
                duration: prefersReducedMotion ? 0.2 : LIQUID_FILL_DURATION_SEC,
                ease: EASE_IN_OUT_CURVE,
              }}
              style={{ willChange: 'clip-path' }}
              className="absolute inset-0 flex items-center justify-center"
            >
              {/* Cahaya cairan silver di belakang logo yang sedang terisi */}
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(226,232,240,0.08) 45%, rgba(15,23,42,0.18) 100%)',
                }}
              />
              <div className="relative w-full h-full p-3.5 flex items-center justify-center">
                {logoFailed ? (
                  <span className="font-display font-extrabold text-xl text-white tracking-wider drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]">
                    SMSI
                  </span>
                ) : (
                  <img
                    src={COMPANY_LOGO_URL}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain drop-shadow-[0_0_14px_rgba(248,250,252,0.35)]"
                  />
                )}
              </div>
            </motion.div>

            {/* Gelombang permukaan cairan (meniscus wave) bergerak naik mengikuti level liquid fill */}
            {!prefersReducedMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ y: '100%', opacity: 0.9 }}
                animate={{ y: '-8%', opacity: [0.9, 1, 0] }}
                transition={{
                  y: { duration: LIQUID_FILL_DURATION_SEC, ease: EASE_IN_OUT_CURVE },
                  opacity: {
                    duration: LIQUID_FILL_DURATION_SEC,
                    times: [0, 0.88, 1],
                    ease: 'linear',
                  },
                }}
                style={{ willChange: 'transform, opacity' }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-full overflow-hidden"
              >
                <div className="absolute inset-x-0 top-0 h-3 -translate-y-1/2 overflow-hidden">
                  <svg
                    viewBox="0 0 240 16"
                    preserveAspectRatio="none"
                    className="w-[200%] h-full smsi-liquid-wave opacity-85"
                  >
                    <path
                      d="M0 8 Q 30 1, 60 8 T 120 8 T 180 8 T 240 8 V 16 H 0 Z"
                      fill="rgba(248, 250, 252, 0.55)"
                    />
                  </svg>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-display font-bold text-xs sm:text-sm tracking-[0.22em] uppercase text-slate-200 max-w-md text-balance leading-relaxed">
            PT SENTOSA MAKMUR SEJAHTERA INDONESIA
          </p>
          <p className="font-mono-num text-xs font-semibold tracking-[0.28em] text-slate-400 tabular-nums">
            {percent}%
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
};
