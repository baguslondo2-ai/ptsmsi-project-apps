import React, { useState } from 'react';
import { COMPANY_LOGO_URL } from '../utils/format';

interface CompanyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({ size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-10 w-10'
      : size === 'lg'
        ? 'h-20 w-20'
        : 'h-14 w-14';

  if (failed) {
    return (
      <div
        className={`${dims} ${className} rounded-2xl flex items-center justify-center font-display font-extrabold text-white tracking-tight shrink-0 border border-slate-300/60`}
        style={{
          background: 'linear-gradient(145deg, #181B24, #08080A)',
          boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
        }}
        aria-label="Logo PT SMSI"
      >
        <span className={size === 'lg' ? 'text-xl' : 'text-sm'}>SMSI</span>
      </div>
    );
  }

  return (
    <img
      src={COMPANY_LOGO_URL}
      alt="Logo Resmi PT SMSI"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} ${className} object-contain shrink-0 select-none`}
    />
  );
};
