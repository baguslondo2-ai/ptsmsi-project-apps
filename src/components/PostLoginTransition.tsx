import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { LoginPage } from './LoginPage';

export type SplitTransitionPhase = 'idle' | 'preparing' | 'splitting';

export const SPLIT_MIN_PREP_MS = 350;
export const SPLIT_ANIMATION_DURATION_MS = 2400;
export const SPLIT_FALLBACK_UNMOUNT_MS = 2650;
export const DASHBOARD_ZOOM_OUT_DURATION_MS = 2200;
export const SPLIT_CURTAIN_EASING_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';

interface PostLoginTransitionProps {
  phase: SplitTransitionPhase;
  isDesktop: boolean;
  onComplete: () => void;
}

/**
 * Transisi Slow-Mo Split Curtain (100% GPU translate3d, tanpa blur berat):
 * - phase === 'preparing': Halaman login tetap menutup penuh di z-50 dengan tombol
 *   menampilkan "Menyiapkan Dashboard..." hingga data & DOM Dashboard Utama siap (isDataReady === true).
 * - phase === 'splitting': Kedua belahan login membuka perlahan selama 2.4s (cubic-bezier(0.16, 1, 0.3, 1)):
 *   - Mode Mobile (< 768px): Belah VERTIKAL (50vw kiri ke -100%, 50vw kanan ke +100%) seperti pintu geser.
 *   - Mode Desktop (>= 768px): Belah HORIZONTAL (50vh atas ke -100%, 50vh bawah ke +100%) seperti tirai layar.
 * - Overlay dilepas (unmount) setelah transisi selesai melalui onTransitionEnd (dengan fallback aman).
 */
export const PostLoginTransition: React.FC<PostLoginTransitionProps> = ({
  phase,
  isDesktop,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    if (phase !== 'splitting') {
      completedRef.current = false;
      return;
    }

    const fallbackTimer = window.setTimeout(
      finishOnce,
      prefersReducedMotion ? 450 : SPLIT_FALLBACK_UNMOUNT_MS
    );
    return () => window.clearTimeout(fallbackTimer);
  }, [phase, prefersReducedMotion]);

  if (phase === 'idle') return null;

  const isSplitting = phase === 'splitting';
  const isPreparing = phase === 'preparing';

  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (!isSplitting) return;
    if (e.target !== e.currentTarget) return;
    if (e.propertyName === 'transform' || (prefersReducedMotion && e.propertyName === 'opacity')) {
      finishOnce();
    }
  };

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        onTransitionEnd={handleTransitionEnd}
        className="fixed inset-0 z-50 overflow-hidden select-none no-print bg-[#050507]"
        style={{
          opacity: isSplitting ? 0 : 1,
          transition: isSplitting ? 'opacity 300ms ease-out' : 'none',
          pointerEvents: isSplitting ? 'none' : 'auto',
          willChange: 'opacity',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
        }}
      >
        <LoginPage
          isTransitionClone
          heroRevealReady
          isPreparingDashboard={isPreparing}
        />
      </div>
    );
  }

  const panelTransition = isSplitting
    ? `transform ${SPLIT_ANIMATION_DURATION_MS}ms ${SPLIT_CURTAIN_EASING_CSS}`
    : 'none';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-50 overflow-hidden select-none no-print"
      style={{
        pointerEvents: isSplitting ? 'none' : 'auto',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
      }}
    >
      {isDesktop ? (
        <>
          {/* Mode Desktop (>= 768px): Belah HORIZONTAL — 50vh Atas membuka ke atas */}
          <div
            onTransitionEnd={handleTransitionEnd}
            className="fixed top-0 left-0 right-0 h-1/2 overflow-hidden bg-[#050507]"
            style={{
              transform: isSplitting
                ? 'translate3d(0, -100%, 0)'
                : 'translate3d(0, 0, 0)',
              transition: panelTransition,
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
            }}
          >
            <div className="w-full h-[200%]">
              <LoginPage
                isTransitionClone
                heroRevealReady
                isPreparingDashboard={isPreparing}
              />
            </div>
            {isSplitting && (
              <>
                <div className="pointer-events-none absolute left-0 right-0 bottom-0 h-8 bg-gradient-to-t from-black/45 to-transparent" />
                <div className="pointer-events-none absolute left-0 right-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
              </>
            )}
          </div>

          {/* Mode Desktop (>= 768px): Belah HORIZONTAL — 50vh Bawah membuka ke bawah */}
          <div
            className="fixed bottom-0 left-0 right-0 h-1/2 overflow-hidden bg-[#050507]"
            style={{
              transform: isSplitting
                ? 'translate3d(0, 100%, 0)'
                : 'translate3d(0, 0, 0)',
              transition: panelTransition,
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
            }}
          >
            <div className="w-full h-[200%] -translate-y-1/2">
              <LoginPage
                isTransitionClone
                heroRevealReady
                isPreparingDashboard={isPreparing}
              />
            </div>
            {isSplitting && (
              <>
                <div className="pointer-events-none absolute left-0 right-0 top-0 h-8 bg-gradient-to-b from-black/45 to-transparent" />
                <div className="pointer-events-none absolute left-0 right-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
              </>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Mode Mobile (< 768px): Belah VERTIKAL — 50vw Kiri membuka ke kiri */}
          <div
            onTransitionEnd={handleTransitionEnd}
            className="fixed top-0 bottom-0 left-0 w-1/2 overflow-hidden bg-[#050507]"
            style={{
              transform: isSplitting
                ? 'translate3d(-100%, 0, 0)'
                : 'translate3d(0, 0, 0)',
              transition: panelTransition,
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
            }}
          >
            <div className="w-[200%] h-full">
              <LoginPage
                isTransitionClone
                heroRevealReady
                isPreparingDashboard={isPreparing}
              />
            </div>
            {isSplitting && (
              <>
                <div className="pointer-events-none absolute top-0 bottom-0 right-0 w-8 bg-gradient-to-l from-black/45 to-transparent" />
                <div className="pointer-events-none absolute top-0 bottom-0 right-0 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent" />
              </>
            )}
          </div>

          {/* Mode Mobile (< 768px): Belah VERTIKAL — 50vw Kanan membuka ke kanan */}
          <div
            className="fixed top-0 bottom-0 right-0 w-1/2 overflow-hidden bg-[#050507]"
            style={{
              transform: isSplitting
                ? 'translate3d(100%, 0, 0)'
                : 'translate3d(0, 0, 0)',
              transition: panelTransition,
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
            }}
          >
            <div className="w-[200%] h-full -translate-x-1/2">
              <LoginPage
                isTransitionClone
                heroRevealReady
                isPreparingDashboard={isPreparing}
              />
            </div>
            {isSplitting && (
              <>
                <div className="pointer-events-none absolute top-0 bottom-0 left-0 w-8 bg-gradient-to-r from-black/45 to-transparent" />
                <div className="pointer-events-none absolute top-0 bottom-0 left-0 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent" />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};
