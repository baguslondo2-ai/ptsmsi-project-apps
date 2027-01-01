import type { AppDataset } from '../types';

export type ExpenseDivisionId = 'jaringan' | 'instalasi' | 'kantor';

export interface UnifiedExpenseLogItem {
  id: string;
  tanggal: string;
  uraian: string;
  lokasi: string;
  kategori: string;
  kategoriRaw: string;
  divisi: ExpenseDivisionId;
  nominal: number;
  status: string;
  pengaju: string;
  source: 'pengeluaran' | 'arus_kas';
}

export interface ExpenseCategorySlice {
  name: string;
  total: number;
}

export const EXPENSE_DIVISION_META: Record<
  ExpenseDivisionId,
  {
    id: ExpenseDivisionId;
    label: string;
    shortLabel: string;
    summaryTitle: string;
    subCategories: string;
  }
> = {
  jaringan: {
    id: 'jaringan',
    label: 'Pengeluaran Jaringan',
    shortLabel: 'Jaringan',
    summaryTitle: '1. Pengeluaran Jaringan',
    subCategories:
      'Uang Makan, Material, Perawatan Armada, Alat Kerja, Gaji Karyawan, Lain-lain, Operasional Sipil, Kas Teknik',
  },
  instalasi: {
    id: 'instalasi',
    label: 'Pengeluaran Instalasi',
    shortLabel: 'Instalasi',
    summaryTitle: '2. Pengeluaran Instalasi',
    subCategories: 'Deposit BBM, Sipil, Sosial, Perijinan Tambah Daya',
  },
  kantor: {
    id: 'kantor',
    label: 'Pengeluaran Kantor & Aset',
    shortLabel: 'Kantor',
    summaryTitle: '3. Pengeluaran Kantor & Aset',
    subCategories:
      'BPJS, PPH 21, DP Mesin Es Batu/Kristal, Bank Garansi, Peremajaan Gedung, Operasional Kantor',
  },
};

/**
 * Klasifikasikan setiap transaksi pengeluaran ke salah satu dari 3 divisi PT SMSI:
 * 1. jaringan
 * 2. instalasi
 * 3. kantor
 */
export function classifyExpenseDivision(
  kategori?: string | null,
  uraian?: string | null,
  lokasi?: string | null
): ExpenseDivisionId {
  const kat = String(kategori || '').toLowerCase().trim();
  const ur = String(uraian || '').toLowerCase().trim();
  const lok = String(lokasi || '').toLowerCase().trim();
  const combined = `${kat} ${ur} ${lok}`;

  // 1. Cek tag eksplisit nama divisi pada kolom kategori
  if (kat === 'instalasi' || kat.includes('pengeluaran instalasi')) {
    return 'instalasi';
  }
  if (kat === 'kantor' || kat.includes('kantor & aset') || kat.includes('operasional kantor')) {
    return 'kantor';
  }
  if (kat === 'jaringan' || kat.includes('pengeluaran jaringan')) {
    return 'jaringan';
  }

  // 2. Cek kata kunci spesifik Divisi Instalasi
  if (
    /instalasi|deposit\s*bbm|tambah\s*daya|perijinan|\bsosial\b/.test(combined) ||
    (/\bsipil\b/.test(combined) && !/operasional\s*sipil/.test(combined))
  ) {
    return 'instalasi';
  }

  // 3. Cek kata kunci spesifik Divisi Kantor & Aset
  if (
    /bpjs|pph\s*21|pph21|spt\s*tahunan|mesin\s*es|es\s*batu|es\s*kristal|bank\s*garansi|buka\s*rekening|peremajaan\s*gedung|gedung|listrik\s*gudang|wifi|slo\s*pb|home\s*charging|sypuma|mbak\s*isna|\bkantor\b|\batk\b|administrasi|sewa\s*kantor/.test(
      combined
    )
  ) {
    return 'kantor';
  }

  // 4. Default ke Divisi Jaringan (Uang Makan, Material, Perawatan Armada, Alat Kerja, Gaji, Operasional Sipil, Kas Teknik, Lain-lain)
  return 'jaringan';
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
    const lokasi = exp.lokasi_proyek || '-';
    items.push({
      id: `exp-${exp.id}`,
      tanggal,
      uraian: exp.uraian || '-',
      lokasi,
      kategori: normalizeExpenseCategoryLabel(rawCat),
      kategoriRaw: rawCat,
      divisi: classifyExpenseDivision(rawCat, exp.uraian, lokasi),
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
    const lokasi = kas.referensi_modul || 'Kas Perusahaan';
    items.push({
      id: `kas-${kas.id}`,
      tanggal,
      uraian: kas.keterangan || '-',
      lokasi,
      kategori: normalizeExpenseCategoryLabel(rawCat),
      kategoriRaw: rawCat,
      divisi: classifyExpenseDivision(rawCat, kas.keterangan, lokasi),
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
