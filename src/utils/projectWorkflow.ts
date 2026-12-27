import type { Proyek, ProyekStatus } from '../types';
import { formatRupiah } from './format';

export const DEFAULT_SKEMA_PEMBAYARAN = 'Termin 3 - 4 Bulan';

export const PROYEK_STATUS_BADGE: Record<ProyekStatus, string> = {
  'Menunggu Dirkeu': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  'Menunggu Dirut': 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  'Diserahkan ke Lapangan': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Perlu Revisi': 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  Ditolak: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  Berjalan: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Perencanaan: 'bg-slate-500/20 text-slate-200 border-slate-400/35',
  Selesai: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45',
  Tertunda: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

export function calcProjectProgress(proyek: Proyek): number {
  const subs = proyek.sub_pekerjaan || [];
  if (subs.length === 0) {
    return Math.min(100, Math.max(0, Math.round(Number(proyek.progres_total_persen) || 0)));
  }
  const totalBobot = subs.reduce((acc, s) => acc + (Number(s.bobot_persen) || 0), 0);
  if (totalBobot <= 0) {
    return Math.min(
      100,
      Math.max(
        0,
        Math.round(
          subs.reduce((acc, s) => acc + (Number(s.progres_persen) || 0), 0) / subs.length
        )
      )
    );
  }
  const weighted = subs.reduce(
    (acc, s) => acc + (Number(s.progres_persen) || 0) * (Number(s.bobot_persen) || 0),
    0
  );
  return Math.min(100, Math.max(0, Math.round(weighted / totalBobot)));
}

export function formatMiliar(val: number): string {
  const num = Number(val) || 0;
  if (Math.abs(num) >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (Math.abs(num) >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return formatRupiah(num);
}

export function isFinanceApproved(proyek: Proyek): boolean {
  return Boolean(proyek.approved_dirkeu_at);
}

export function isFieldActiveProject(proyek: Proyek): boolean {
  return (
    proyek.status === 'Diserahkan ke Lapangan' ||
    proyek.status === 'Berjalan' ||
    proyek.status === 'Selesai'
  );
}

export function getWorkflowStageNumber(status: ProyekStatus): 1 | 2 | 3 | 4 {
  switch (status) {
    case 'Perencanaan':
    case 'Perlu Revisi':
    case 'Ditolak':
    case 'Menunggu Dirkeu':
      return 2;
    case 'Menunggu Dirut':
      return 3;
    case 'Diserahkan ke Lapangan':
    case 'Berjalan':
    case 'Selesai':
    case 'Tertunda':
      return 4;
    default:
      return 1;
  }
}

export function getSubBobotTotal(subs: Array<{ bobot_persen: number }>): number {
  return Math.round(subs.reduce((acc, s) => acc + (Number(s.bobot_persen) || 0), 0) * 10) / 10;
}
