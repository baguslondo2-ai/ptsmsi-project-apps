import React, { createContext, useContext } from 'react';

export const BentoRevealContext = createContext<boolean>(true);

export function useBentoReveal(): boolean {
  return useContext(BentoRevealContext);
}

interface BentoContainerProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

/**
 * Kontainer statis ringan tanpa staggered fade-in / Framer Motion overhead
 * agar perpindahan tab dan render halaman berlangsung instan.
 */
export const BentoContainer: React.FC<BentoContainerProps> = ({
  children,
  className = 'space-y-6',
  id,
}) => {
  return <div id={id} className={className}>{children}</div>;
};

interface BentoFrameGroupProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

/**
 * Pembungkus frame statis Metallic Silver 3D tanpa animasi gerak atau will-change berlapis.
 */
export const BentoFrameGroup: React.FC<BentoFrameGroupProps> = ({
  children,
  className = 'silver-frame-3d',
  id,
}) => {
  return <div id={id} className={className}>{children}</div>;
};

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
  id?: string;
}

/**
 * Item kartu individual statis tanpa translateY hover lift atau animasi masuk lambat.
 * Efek garis silver chrome memutar saat hover tetap ditangani penuh lewat CSS ::after.
 */
export const BentoCard: React.FC<BentoCardProps> = ({
  children,
  className,
  id,
}) => {
  return <div id={id} className={className}>{children}</div>;
};
