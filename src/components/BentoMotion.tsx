import React, { createContext, useContext } from 'react';

export const BentoRevealContext = createContext<boolean>(true);

export function useBentoReveal(): boolean {
  return useContext(BentoRevealContext);
}

interface BentoContainerProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Kontainer statis ringan tanpa staggered fade-in / Framer Motion overhead
 * agar perpindahan tab dan render halaman berlangsung instan.
 */
export const BentoContainer: React.FC<BentoContainerProps> = ({
  children,
  className = 'space-y-6',
}) => {
  return <div className={className}>{children}</div>;
};

interface BentoFrameGroupProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Pembungkus frame statis Metallic Silver 3D tanpa animasi gerak atau will-change berlapis.
 */
export const BentoFrameGroup: React.FC<BentoFrameGroupProps> = ({
  children,
  className = 'silver-frame-3d',
}) => {
  return <div className={className}>{children}</div>;
};

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
}

/**
 * Item kartu individual statis tanpa translateY hover lift atau animasi masuk lambat.
 * Efek garis silver chrome memutar saat hover tetap ditangani penuh lewat CSS ::after.
 */
export const BentoCard: React.FC<BentoCardProps> = ({
  children,
  className,
}) => {
  return <div className={className}>{children}</div>;
};
