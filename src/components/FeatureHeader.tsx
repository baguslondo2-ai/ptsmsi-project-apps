import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ROLE_LABELS, type UserProfile } from '../types';
import { CompanyLogo } from './CompanyLogo';

interface FeatureHeaderProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  user?: UserProfile | null;
  className?: string;
}

export const FeatureHeader: React.FC<FeatureHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  user,
  className = '',
}) => {
  return (
    <header
      className={`px-5 py-4 sm:px-6 sm:py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-white ${className}`}
      style={{
        background: 'linear-gradient(135deg, #8B0000 0%, #5C0000 100%)',
        borderRadius: '20px',
        border: '1px solid rgba(15, 23, 42, 0.42)',
        boxShadow:
          '0 12px 24px -6px rgba(15, 23, 42, 0.28), 0 4px 10px -2px rgba(15, 23, 42, 0.2), inset 0 -3px 8px rgba(15, 23, 42, 0.35)',
      }}
    >
      <div className="flex items-center gap-4 min-w-0">
        <div
          className="bg-[#F4F6FA] p-2 rounded-2xl shrink-0 border border-slate-900/25 flex items-center justify-center"
          style={{
            boxShadow: '0 8px 18px -4px rgba(15, 23, 42, 0.45)',
          }}
        >
          <CompanyLogo size="sm" className="!h-11 !w-11 sm:!h-12 sm:!w-12" />
        </div>

        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/95 leading-none mb-1">
            PT SMSI
          </p>
          <h1 className="font-display text-xl md:text-2xl font-bold text-white tracking-tight truncate">
            {title}
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-200/90 font-medium truncate mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>

      {user && (
        <div
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl self-start md:self-center shrink-0 border border-slate-950/40 max-w-full"
          style={{
            background: 'rgba(15, 23, 42, 0.28)',
            boxShadow: 'inset 0 2px 5px rgba(15, 23, 42, 0.45)',
          }}
        >
          <Icon className="w-4 h-4 text-amber-200 shrink-0" />
          <span className="text-xs font-semibold text-slate-100 truncate">
            {ROLE_LABELS[user.role]} • {user.nama_lengkap}
          </span>
        </div>
      )}
    </header>
  );
};
