import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { LoginPage } from './LoginPage';

export type SplitTransitionPhase = 'idle' | 'preparing' | 'splitting';

export const SPLIT_MIN_PREP_MS = 120;
export const SPLIT_PRIORITY_TIMEOUT_MS = 1500;
export const SPLIT_ANIMATION_DURATION_MS = 1400;
export const SPLIT_FALLBACK_UNMOUNT_MS = 1600;
export const DASHBOARD_ZOOM_OUT_DURATION_MS = 1400;
export const SPLIT_CURTAIN_EASING_CSS = 'cubic-bezier(0.22, 1, 0.36, 1)';

interface PostLoginTransitionProps {
  phase: SplitTransitionPhase;
  isDesktop: boolean;
  onComplete: () => void;
  statusText?: string;
}

/**
 * Transisi Split Curtain Sinematik 1.4s (100% GPU translate3d, tanpa backdrop-filter blur):
 * - phase === 'preparing': Overlay login menutup rapat di z-50 sementara Dashboard Utama
 *   di-render penuh di lapisan belakang (z-10, opacity: 1, visibility: visible).
 *   Ditahan singkat 120ms + 2 frame rAF agar UI langsung tampil instan tanpa menunggu fetch tabel.
 * - phase === 'splitting': Kedua belahan login membuka slow-mo pas (1.4s, cubic-bezier(0.22, 1, 0.36, 1)):
 *   - Mode Desktop (>= 768px): Belah KIRI & KANAN (50vw kiri ke -100%, 50vw kanan ke +100%).
 *   - Mode Mobile PWA (< 768px): Belah ATAS & BAWAH (50vh atas ke -100%, 50vh bawah ke +100%).
 * - Overlay dilepas (unmount) tepat setelah transisi selesai melalui onTransitionEnd (dengan fallback aman).
 */
export const PostLoginTransition: React.FC<PostLoginTransitionProps> = ({
  phase,
  isDesktop,
  onComplete,
  statusText = 'Menyiapkan Ruang Kerja & Sinkronisasi Data...',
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
          transition: isSplitting ? 'opacity 350ms ease-out' : 'none',
          pointerEvents: isSplitting ? 'none' : 'auto',
          willChange: 'opacity',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
        }}
      >
        <LoginPage
          isTransitionClone
          heroRevealReady
          isPreparingDashboard={false}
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
      className="fixed inset-0 z-50 overflow-hidden select-none no-print smsi-split-overlay"
      style={{
        pointerEvents: isSplitting ? 'none' : 'auto',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
      }}
    >
      {isDesktop ? (
        <>
          {/* Mode Desktop (>= 768px): Belah KIRI & KANAN — 50vw Kiri bergeser ke kiri */}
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
                isPreparingDashboard={false}
              />
            </div>
            {isSplitting && (
              <>
                <div className="pointer-events-none absolute top-0 bottom-0 right-0 w-8 bg-gradient-to-l from-black/45 to-transparent" />
                <div className="pointer-events-none absolute top-0 bottom-0 right-0 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent" />
              </>
            )}
          </div>

          {/* Mode Desktop (>= 768px): Belah KIRI & KANAN — 50vw Kanan bergeser ke kanan */}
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
                isPreparingDashboard={false}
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
      ) : (
        <>
          {/* Mode Mobile PWA (< 768px): Belah ATAS & BAWAH — 50vh Atas naik ke atas */}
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
                isPreparingDashboard={false}
              />
            </div>
            {isSplitting && (
              <>
                <div className="pointer-events-none absolute left-0 right-0 bottom-0 h-8 bg-gradient-to-t from-black/45 to-transparent" />
                <div className="pointer-events-none absolute left-0 right-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
              </>
            )}
          </div>

          {/* Mode Mobile PWA (< 768px): Belah ATAS & BAWAH — 50vh Bawah turun ke bawah */}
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
                isPreparingDashboard={false}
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
      )}

      {/* Indikator status singkat di tengah sambungan layar login selama DOM dashboard & sync prioritas diproses */}
      {!isSplitting && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center px-4">
          <div
            className="inline-flex items-center gap-2.5 rounded-2xl border border-slate-300/30 bg-[#0B0D12]/95 px-4 py-2.5 text-xs font-bold tracking-wide text-[#F8FAFC] shadow-[0_18px_40px_-10px_rgba(0,0,0,0.9)]"
            style={{
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
            }}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-200 shrink-0" />
            <span className="truncate max-w-[260px] sm:max-w-xs">{statusText}</span>
          </div>
        </div>
      )}
    </div>
  );
};
