import React from 'react';

interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  hoverScale?: number;
}

/**
 * Pembungkus kartu statis ringan — menghapus kalkulasi tilt mousemove & spring physics
 * untuk performa render dan scrolling yang instan di semua perangkat.
 */
export const TiltCard3D: React.FC<TiltCard3DProps> = ({
  children,
  className = '',
}) => {
  return (
    <div className={className}>
      <div className="h-full w-full">{children}</div>
    </div>
  );
};
