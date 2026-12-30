import type { AppDataset } from '../types';

export interface UnifiedExpenseLogItem {
  id: string;
  tanggal: string;
  uraian: string;
  lokasi: string;
  kategori: string;
  kategoriRaw: string;
  nominal: number;
  status: string;
  pengaju: string;
  source: 'pengeluaran' | 'arus_kas';
}

export interface ExpenseCategorySlice {
  name: string;
  total: number;
}

/**
 * Normalisasi label kategori real-time dari Supabase tanpa menghilangkan nama spesifik
 * seperti "Servis Armada", "Beli Alat", "BBM", "Material", "Gaji", dll.
 */
export function normalizeExpenseCategoryLabel(raw?: string | null): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Lain-lain';
  return cleaned;
}

export function normalizeCategoryKey(raw?: string | null): string {
  return normalizeExpenseCategoryLabel(raw).toLowerCase();
}

export function matchesExpenseCategory(itemCategory: string, selectedCategory: string | null): boolean {
  if (!selectedCategory) return true;
  return normalizeCategoryKey(itemCategory) === normalizeCategoryKey(selectedCategory);
}

/**
 * Gabungkan log pengeluaran real-time dari public.pengeluaran & mutasi KELUAR public.arus_kas
 * tanpa data dummy dan tanpa perhitungan ganda (deduplikasi via referensi_id).
 */
export function buildUnifiedExpenseLog(
  data: AppDataset,
  bulan: number,
  tahun: number,
  scope: 'MONTH' | 'ALL' = 'MONTH'
): UnifiedExpenseLogItem[] {
  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;
  const items: UnifiedExpenseLogItem[] = [];
  const linkedPengeluaranIds = new Set<string>();

  for (const exp of data.pengeluaran || []) {
    const tanggal = exp.tanggal || '';
    if (scope === 'MONTH' && !tanggal.startsWith(monthPrefix)) continue;
    linkedPengeluaranIds.add(exp.id);
    const rawCat = exp.kategori || 'Lain-lain';
    items.push({
      id: `exp-${exp.id}`,
      tanggal,
      uraian: exp.uraian || '-',
      lokasi: exp.lokasi_proyek || '-',
      kategori: normalizeExpenseCategoryLabel(rawCat),
      kategoriRaw: rawCat,
      nominal: Math.max(0, Number(exp.nominal) || 0),
      status: exp.status || 'Diajukan',
      pengaju: exp.created_by_name || '-',
      source: 'pengeluaran',
    });
  }

  for (const kas of data.arus_kas || []) {
    if (kas.tipe !== 'KELUAR') continue;
    const tanggal = kas.tanggal || '';
    if (scope === 'MONTH' && !tanggal.startsWith(monthPrefix)) continue;
    if (kas.referensi_id && linkedPengeluaranIds.has(kas.referensi_id)) continue;
    const rawCat = kas.kategori || kas.referensi_modul || 'Lain-lain';
    items.push({
      id: `kas-${kas.id}`,
      tanggal,
      uraian: kas.keterangan || '-',
      lokasi: kas.referensi_modul || 'Kas Perusahaan',
      kategori: normalizeExpenseCategoryLabel(rawCat),
      kategoriRaw: rawCat,
      nominal: Math.max(0, Number(kas.nominal) || 0),
      status: 'Tercatat Kas',
      pengaju: kas.created_by_name || '-',
      source: 'arus_kas',
    });
  }

  return items.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
}

/**
 * Hitung irisan kategori 3D Exploded Pie Chart langsung dari transaksi real-time
 * public.pengeluaran (non-Ditolak) & mutasi KELUAR public.arus_kas.
 */
export function buildRealtimeExpenseSlices(
  data: AppDataset,
  bulan: number,
  tahun: number,
  scope: 'MONTH' | 'ALL' = 'MONTH'
): ExpenseCategorySlice[] {
  const logs = buildUnifiedExpenseLog(data, bulan, tahun, scope);
  const map = new Map<string, { label: string; total: number }>();

  for (const row of logs) {
    if (row.status.toLowerCase() === 'ditolak') continue;
    if (row.nominal <= 0) continue;
    const key = normalizeCategoryKey(row.kategori);
    const prev = map.get(key);
    if (prev) {
      prev.total += row.nominal;
    } else {
      map.set(key, { label: row.kategori, total: row.nominal });
    }
  }

  return Array.from(map.values())
    .map((entry) => ({ name: entry.label, total: entry.total }))
    .sort((a, b) => b.total - a.total);
}
