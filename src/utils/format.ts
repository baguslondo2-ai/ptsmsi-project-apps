export const COMPANY_LOGO_URL =
  'https://cdn.phototourl.com/anon/2026-12-18-4556a098-4f27-4119-be45-563abe2030f8.png';
export const COMPANY_FULL_NAME = 'PT Sentosa Makmur Sejahtera Indonesia';
export const COMPANY_SHORT_NAME = 'PT SMSI';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const prefix = safe < 0 ? '-Rp ' : 'Rp ';
  const absFormatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.abs(Math.round(safe)));
  return `${prefix}${absFormatted}`;
}

export function formatTanggal(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatWaktu(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getDaysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}
