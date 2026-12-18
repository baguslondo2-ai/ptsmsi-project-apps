import React, { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { formatRupiah } from '../utils/format';

interface AnimatedRupiahCounterProps {
  value: number;
  duration?: number;
  className?: string;
}

/**
 * Rolling Rupiah Counter bertenaga framer-motion animate()
 * Menghitung naik secara halus dari 0 (atau nilai sebelumnya) ke nilai saldo terbaru.
 */
export const AnimatedRupiahCounter: React.FC<AnimatedRupiahCounterProps> = ({
  value,
  duration = 2.0,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(prefersReducedMotion ? value : 0);
  const prevValueRef = useRef<number>(prefersReducedMotion ? value : 0);

  useEffect(() => {
    const safeTarget = Number.isFinite(value) ? value : 0;
    if (prefersReducedMotion) {
      setDisplayValue(safeTarget);
      prevValueRef.current = safeTarget;
      return;
    }

    const from = prevValueRef.current;
    const controls = animate(from, safeTarget, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        setDisplayValue(Math.round(latest));
      },
      onComplete: () => {
        setDisplayValue(safeTarget);
        prevValueRef.current = safeTarget;
      },
    });

    return () => {
      controls.stop();
    };
  }, [value, duration, prefersReducedMotion]);

  return (
    <span className={`font-mono-num tabular-nums font-bold text-rupiah-metallic ${className}`}>
      {formatRupiah(displayValue)}
    </span>
  );
};
