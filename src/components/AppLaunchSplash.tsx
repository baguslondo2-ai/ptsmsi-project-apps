import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { COMPANY_LOGO_URL } from '../utils/format';
import { useTheme } from '../context/ThemeContext';

interface AppLaunchSplashProps {
  onStartCrossFade: () => void;
  onComplete: () => void;
}

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  onStartCrossFade,
  onComplete,
}) => {
  const { isDark } = useTheme();
  const [phase, setPhase] = useState<'filling' | 'sweep' | 'exiting'>('filling');
  const wavePathRef = useRef<SVGPathElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  // MotionValue untuk melacak kemajuan pengisian 0 -> 1 di 60fps
  const fillProgress = useMotionValue(0);
  const logoRevealOpacity = useTransform(fillProgress, [0.88, 1], [0, 1]);

  const startedCrossFadeRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    const fillDurationMs = 1650;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / fillDurationMs);
      // Smooth cubic ease-in-out untuk kenaikan konstan tanpa tersendat
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      fillProgress.set(eased);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${eased})`;
      }

      if (wavePathRef.current) {
        // yBase turun dari 132 (0%) hingga -16 (100%) pada viewBox 128x128
        const yBase = 132 - eased * 148;
        const phaseShift = (elapsed / 1000) * 5.2;
        const amp = Math.max(2.5, (1 - eased * 0.75) * 7.5);

        let d = `M 0 ${yBase.toFixed(2)}`;
        for (let x = 0; x <= 128; x += 8) {
          const y = yBase + Math.sin((x / 128) * Math.PI * 3.2 + phaseShift) * amp;
          d += ` L ${x} ${y.toFixed(2)}`;
        }
        d += ' L 128 140 L 0 140 Z';
        wavePathRef.current.setAttribute('d', d);
      }

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setPhase((prev) => (prev === 'filling' ? 'sweep' : prev));
      }
    };

    rafId = window.requestAnimationFrame(tick);

    const tExit = window.setTimeout(() => {
      if (!startedCrossFadeRef.current) {
        startedCrossFadeRef.current = true;
        setPhase('exiting');
        onStartCrossFade();
      }
    }, 2200);

    const tFallback = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    }, 3250);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tExit);
      window.clearTimeout(tFallback);
    };
  }, [fillProgress, onStartCrossFade, onComplete]);

  return (
    <motion.div
      initial={{ y: '0%' }}
      animate={phase === 'exiting' ? { y: '-100%' } : { y: '0%' }}
      transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
      onAnimationComplete={() => {
        if (phase === 'exiting' && !completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }}
      style={{
        background: isDark
          ? 'linear-gradient(160deg, #02060E 0%, #1F020B 48%, #6E0220 82%, #C50337 100%)'
          : '#EAEFF5',
        backgroundImage: isDark
          ? 'linear-gradient(160deg, #02060E 0%, #1F020B 48%, #6E0220 82%, #C50337 100%)'
          : 'radial-gradient(ellipse 60% 45% at 15% 15%, rgba(122, 0, 0, 0.08), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 85%, rgba(74, 0, 0, 0.07), transparent 72%)',
        boxShadow: '0 18px 36px -8px rgba(15, 23, 42, 0.25)',
        willChange: 'transform',
      }}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 select-none"
      aria-label="Memuat Aplikasi PT SMSI"
    >
      {/* Wadah Maroon 3D + Logo Liquid Fill 128x128 */}
      <div className="maroon-frame-3d">
        <div className="relative w-32 h-32 rounded-2xl overflow-hidden bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-center p-3">
          {/* 1. Siluet Monokrom Redup */}
          <img
            src={COMPANY_LOGO_URL}
            alt="Siluet Logo PT SMSI"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain grayscale opacity-25 contrast-125 pointer-events-none"
          />

          {/* 2. SVG Liquid Wave Fill Merah Maroon 3D (#8B0000) digerakkan requestAnimationFrame 60fps */}
          <svg
            viewBox="0 0 128 128"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="smsiSplashMaroon" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8B0000" stopOpacity="0.94" />
                <stop offset="100%" stopColor="#5C0000" stopOpacity="0.98" />
              </linearGradient>

              <clipPath id="smsiLiquidWaveClip">
                <path
                  ref={wavePathRef}
                  d="M 0 132 L 128 132 L 128 140 L 0 140 Z"
                />
              </clipPath>
            </defs>

            <g clipPath="url(#smsiLiquidWaveClip)">
              <rect x="0" y="0" width="128" height="128" fill="url(#smsiSplashMaroon)" />
              <image
                href={COMPANY_LOGO_URL}
                x="12"
                y="12"
                width="104"
                height="104"
                preserveAspectRatio="xMidYMid meet"
                opacity="0.95"
              />
            </g>
          </svg>

          {/* 3. Logo Penuh Warna Tajam + Clear Wave Sweep saat 100% */}
          <motion.div
            style={{ opacity: logoRevealOpacity }}
            className="absolute inset-0 p-3 flex items-center justify-center bg-[#F8FAFC]/85 pointer-events-none"
          >
            <img
              src={COMPANY_LOGO_URL}
              alt="Logo Resmi PT SMSI"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </motion.div>

          {phase !== 'filling' && (
            <motion.div
              initial={{ x: '-140%' }}
              animate={{ x: '160%' }}
              transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-y-0 w-20 pointer-events-none"
              style={{
                background:
                  'linear-gradient(108deg, transparent 10%, rgba(203, 213, 225, 0.55) 50%, transparent 90%)',
              }}
            />
          )}
        </div>
      </div>

      {/* Identitas Perusahaan */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1], delay: 0.12 }}
        className="mt-6 text-center space-y-1.5 max-w-md px-4"
      >
        <p className="font-display font-extrabold text-base sm:text-xl tracking-tight text-[#7A0000] dark:text-white text-balance">
          PT Sentosa Makmur Sejahtera Indonesia
        </p>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold">
          PT SMSI · Sistem Manajemen Keuangan &amp; Operasional Vendor Jaringan PLN
        </p>
      </motion.div>

      {/* Indikator Bar 60fps Tanpa Angka */}
      <div className="mt-5 w-44 h-1.5 rounded-full bg-slate-200 dark:bg-black/50 overflow-hidden border border-[#CBD5E1] dark:border-rose-500/40">
        <div
          ref={progressBarRef}
          style={{
            transform: 'scaleX(0)',
            transformOrigin: 'left center',
            background: isDark
              ? 'linear-gradient(90deg, #C50337 0%, #FB7185 100%)'
              : 'linear-gradient(90deg, #8B0000 0%, #5C0000 100%)',
            willChange: 'transform',
          }}
          className="h-full w-full rounded-full"
        />
      </div>
    </motion.div>
  );
};
