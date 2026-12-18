import React, { createContext, useContext } from 'react';
import { motion, type Variants } from 'framer-motion';

export const bentoContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.04,
    },
  },
};

export const bentoItemVariants: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 360,
      damping: 28,
      mass: 0.75,
    },
  },
};

export const bentoFrameGroupVariants: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 360,
      damping: 28,
      mass: 0.75,
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const BentoRevealContext = createContext<boolean>(true);

export function useBentoReveal(): boolean {
  return useContext(BentoRevealContext);
}

interface BentoContainerProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Kontainer induk Staggered Bento Cascade (hidden -> visible) yang memicu
 * animasi masuk berurutan tepat saat logo PT SMSI selesai terbang dan menempel di navbar,
 * serta otomatis terpicu ulang setiap kali pengguna berpindah tab/modul.
 */
export const BentoContainer: React.FC<BentoContainerProps> = ({
  children,
  className = 'space-y-6',
}) => {
  const isRevealed = useBentoReveal();

  return (
    <motion.div
      className={className}
      variants={bentoContainerVariants}
      initial="hidden"
      animate={isRevealed ? 'visible' : 'hidden'}
    >
      {children}
    </motion.div>
  );
};

interface BentoFrameGroupProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Pembungkus frame Metallic Silver 3D yang berisi beberapa BentoCard grid
 * agar frame dan setiap kartu di dalamnya ikut berurutan dengan kurva spring.
 */
export const BentoFrameGroup: React.FC<BentoFrameGroupProps> = ({
  children,
  className = 'silver-frame-3d',
}) => {
  return (
    <motion.div
      className={className}
      variants={bentoFrameGroupVariants}
      style={{ willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
};

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
}

/**
 * Item kartu individual dengan varian staggered spring + interaksi mikro hover (y: -4px).
 */
export const BentoCard: React.FC<BentoCardProps> = ({
  children,
  className,
  hoverLift = true,
}) => {
  return (
    <motion.div
      className={className}
      variants={bentoItemVariants}
      whileHover={
        hoverLift
          ? {
              y: -5,
              scale: 1.01,
              transition: { type: 'spring', stiffness: 340, damping: 24 },
            }
          : undefined
      }
      style={{ willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
};
