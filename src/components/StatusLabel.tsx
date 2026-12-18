import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  XCircle,
} from 'lucide-react';

interface StatusLabelProps {
  status: string;
}

export const StatusLabel: React.FC<StatusLabelProps> = ({ status }) => {
  switch (status) {
    case 'Dibayar':
    case 'Lunas':
    case 'Baik':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Disetujui':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC] whitespace-nowrap">
          <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Diajukan':
    case 'Draft':
    case 'Dicatat':
    case 'Lunas Sebagian':
    case 'Perlu Servis':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Ditolak':
    case 'Belum Lunas':
    case 'Dalam Perbaikan':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EF4444] whitespace-nowrap">
          {status === 'Ditolak' ? (
            <XCircle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{status}</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] whitespace-nowrap">
          <span>{status}</span>
        </span>
      );
  }
};
