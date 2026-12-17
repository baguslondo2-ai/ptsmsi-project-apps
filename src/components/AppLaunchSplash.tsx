import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { COMPANY_LOGO_URL } from '../utils/format';

interface AppLaunchSplashProps {
  onStartCrossFade: () => void;
  onComplete: () => void;
}

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  onStartCrossFade,
  onComplete,
}) => {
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
    }, 3200);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tExit);
      window.clearTimeout(tFallback);
    };
  }, [fillProgress, onStartCrossFade, onComplete]);

  const handleSkip = () => {
    if (!startedCrossFadeRef.current) {
      startedCrossFadeRef.current = true;
      setPhase('exiting');
      onStartCrossFade();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 1, scale: 1 }}
      animate={
        phase === 'exiting'
          ? { opacity: 0, scale: 1.04 }
          : { opacity: 1, scale: 1 }
      }
      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      onAnimationComplete={() => {
        if (phase === 'exiting' && !completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }}
      style={{
        background: 'linear-gradient(145deg, #0F172A 0%, #140000 58%, #240000 100%)',
        willChange: 'transform, opacity',
      }}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 select-none"
      aria-label="Memuat Aplikasi PT SMSI"
    >
      {/* Wadah Logo Liquid Fill 128x128 */}
      <div className="relative w-32 h-32 rounded-3xl overflow-hidden bg-slate-950/75 border border-red-950/70 shadow-[0_18px_40px_-8px_rgba(2,6,23,0.85)] flex items-center justify-center p-3">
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
              <stop offset="0%" stopColor="#990000" stopOpacity="0.94" />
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
          className="absolute inset-0 p-3 flex items-center justify-center bg-slate-950/20 pointer-events-none"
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
                'linear-gradient(108deg, transparent 10%, rgba(248, 250, 252, 0.34) 50%, transparent 90%)',
            }}
          />
        )}
      </div>

      {/* Identitas Perusahaan */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.15 }}
        className="mt-6 text-center space-y-1.5"
      >
        <p className="font-display font-extrabold text-lg sm:text-xl tracking-wide text-white">
          PT SMSI
        </p>
        <p className="text-xs sm:text-sm text-red-100/80 font-medium">
          Sistem Manajemen Keuangan &amp; Operasional Jaringan PLN
        </p>
      </motion.div>

      {/* Indikator Bar 60fps Tanpa Angka */}
      <div className="mt-5 w-44 h-1.5 rounded-full bg-slate-900/90 overflow-hidden border border-red-950/60">
        <div
          ref={progressBarRef}
          style={{
            transform: 'scaleX(0)',
            transformOrigin: 'left center',
            background: 'linear-gradient(90deg, #8B0000 0%, #DC2626 100%)',
            willChange: 'transform',
          }}
          className="h-full w-full rounded-full"
        />
      </div>

      {/* Tombol Lewati */}
      <button
        type="button"
        onClick={handleSkip}
        className="fixed bottom-6 right-6 px-4 py-2 rounded-full text-xs font-bold text-red-100/85 hover:text-white bg-slate-900/80 hover:bg-[#5C0000] border border-red-900/50 shadow-lg cursor-pointer transition-colors"
      >
        Lewati
      </button>
    </motion.div>
  );
};
