import { EXPENSE_DIVISION_META, classifyExpenseDivision } from './expenseCategory';

export type CanonicalRekeningKey =
  | 'bni_direct'
  | 'bca_lama'
  | 'bca_baru'
  | 'bni_baru'
  | 'cash_on_hand';

export interface CanonicalRekeningSpec {
  key: CanonicalRekeningKey;
  urutan: number;
  nama_bank: string;
  nomor_rekening: string;
  jenis: 'Bank' | 'Kas Tunai';
  label_pendek: string;
}

export const PT_SMSI_CANONICAL_REKENING: CanonicalRekeningSpec[] = [
  {
    key: 'bni_direct',
    urutan: 1,
    nama_bank: 'Bank BNI Direct',
    nomor_rekening: '195964664',
    jenis: 'Bank',
    label_pendek: 'BNI Direct (195964664)',
  },
  {
    key: 'bca_lama',
    urutan: 2,
    nama_bank: 'Bank BCA Lama',
    nomor_rekening: '2381166211',
    jenis: 'Bank',
    label_pendek: 'BCA Lama (2381166211)',
  },
  {
    key: 'bca_baru',
    urutan: 3,
    nama_bank: 'Bank BCA Baru',
    nomor_rekening: '2381517952',
    jenis: 'Bank',
    label_pendek: 'BCA Baru (2381517952)',
  },
  {
    key: 'bni_baru',
    urutan: 4,
    nama_bank: 'Bank BNI Baru',
    nomor_rekening: '346',
    jenis: 'Bank',
    label_pendek: 'BNI Baru (346)',
  },
  {
    key: 'cash_on_hand',
    urutan: 5,
    nama_bank: 'Cash on Hand',
    nomor_rekening: 'Kas Tunai Kantor Pusat',
    jenis: 'Kas Tunai',
    label_pendek: 'Cash on Hand (Kas Tunai)',
  },
];

export function matchCanonicalRekeningKey(
  text: string | undefined | null
): CanonicalRekeningKey | null {
  const s = String(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  if (s.includes('195964664') || s.includes('bni direct') || s.includes('direct 195')) {
    return 'bni_direct';
  }
  if (s.includes('2381166211') || s.includes('bca lama')) {
    return 'bca_lama';
  }
  if (s.includes('2381517952') || s.includes('bca baru')) {
    return 'bca_baru';
  }
  if (s.includes('bni baru') || s.includes('bni 346') || /\b346\b/.test(s)) {
    return 'bni_baru';
  }
  if (
    s.includes('cash on hand') ||
    s.includes('kas tunai') ||
    s.includes('kas kantor') ||
    s === 'cash' ||
    s === 'tunai' ||
    s.includes('petty cash')
  ) {
    return 'cash_on_hand';
  }
  if (s.includes('bca')) return 'bca_baru';
  if (s.includes('bni')) return 'bni_direct';
  return null;
}

export interface ParsedRekeningBalance {
  key: CanonicalRekeningKey;
  nama_bank: string;
  nomor_rekening: string;
  jenis: 'Bank' | 'Kas Tunai';
  saldo_awal: number;
  saldo_berjalan: number;
}

export interface ParsedArusKasRow {
  tanggal: string;
  rekening_key: CanonicalRekeningKey;
  tipe: 'MASUK' | 'KELUAR';
  kategori: string;
  nominal: number;
  keterangan: string;
}

export interface ParsedPengeluaranRow {
  tanggal: string;
  kategori: string;
  uraian: string;
  lokasi_proyek: string;
  nominal: number;
  status: 'Dibayar' | 'Disetujui' | 'Diajukan';
  rekening_key?: CanonicalRekeningKey;
  keterangan?: string;
}

export interface ParsedPiutangRow {
  tanggal: string;
  nama_pihak: string;
  nomor_invoice: string;
  proyek: string;
  total_piutang: number;
  terbayar: number;
  sisa_piutang: number;
  jatuh_tempo: string;
  status: 'Belum Lunas' | 'Sebagian' | 'Lunas';
  keterangan: string;
}

export interface ParsedMaterialRow {
  kode_material: string;
  nama_material: string;
  satuan: string;
  stok_saat_ini: number;
  stok_minimum: number;
  harga_satuan_terakhir: number;
  lokasi_gudang: string;
}

export interface ParsedServisArmadaRow {
  unit_code: string;
  tanggal: string;
  jenis_servis: string;
  bengkel_vendor: string;
  biaya: number;
  keterangan: string;
}

export interface ParsedKaryawanGajiRow {
  nik: string;
  nama: string;
  jabatan: string;
  divisi: string;
  no_hp: string;
  gaji_pokok: number;
  tunjangan: number;
  lembur: number;
  uang_makan: number;
  bbm: number;
  potongan: number;
  total_bersih: number;
  status_gaji: 'Draft' | 'Disetujui' | 'Dibayar';
}

export interface ParsedSmsiWorkbook {
  fileName: string;
  bulan: number;
  tahun: number;
  matchedSheets: string[];
  allSheets: string[];
  rekeningBalances: ParsedRekeningBalance[];
  arusKasRows: ParsedArusKasRow[];
  pengeluaranRows: ParsedPengeluaranRow[];
  piutangRows: ParsedPiutangRow[];
  materialRows: ParsedMaterialRow[];
  servisArmadaRows: ParsedServisArmadaRow[];
  karyawanGajiRows: ParsedKaryawanGajiRow[];
  warnings: string[];
}

const MONTH_NAME_MAP: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12,
};

const KNOWN_FLEET_CODES = [
  'NEW YELLOW',
  'GRANMAX',
  'ESPAS',
  'INNOVA',
  'YARIS',
  'KST',
  'K5T',
  'HST',
  'H5T',
  'L3B',
  'L3L',
  'KB',
  'NY',
];

const UNIT_PATTERN =
  /^(pcs|pc|bh|buah|unit|set|meter|mtr|m|btg|batang|rol|roll|kg|dus|pack|box|lot|ltr|liter|ls)$/i;

export function parseIdNumber(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (raw === null || raw === undefined) return 0;
  let str = String(raw).trim();
  if (!str || str === '-' || str === '—' || str.toLowerCase() === 'rp -') return 0;

  let isNegative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    isNegative = true;
    str = str.slice(1, -1);
  }
  if (str.startsWith('-')) {
    isNegative = true;
    str = str.slice(1);
  }

  str = str.replace(/rp/gi, '').replace(/\s+/g, '').replace(/[^0-9.,]/g, '');
  if (!str) return 0;

  const lastDot = str.lastIndexOf('.');
  const lastComma = str.lastIndexOf(',');

  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const afterComma = str.slice(lastComma + 1);
    if (afterComma.length === 3 && str.indexOf(',') !== lastComma) {
      str = str.replace(/,/g, '');
    } else if (afterComma.length === 3 && /^\d{1,3}$/.test(str.slice(0, lastComma))) {
      str = str.replace(/,/g, '');
    } else {
      str = str.replace(',', '.');
    }
  } else if (lastDot !== -1) {
    const parts = str.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      str = str.replace(/\./g, '');
    }
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed)) return 0;
  return isNegative ? -parsed : parsed;
}

function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 25000 || serial > 80000) return null;
  const utcDays = Math.floor(serial - 25569);
  const utcMs = utcDays * 86400 * 1000;
  const d = new Date(utcMs);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseSpreadsheetDate(raw: unknown, fallbackIso: string): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number') {
    const serialIso = excelSerialToIso(raw);
    if (serialIso) return serialIso;
  }
  const s = String(raw ?? '').trim();
  if (!s) return fallbackIso;

  const numOnly = Number(s);
  if (/^\d{5}(\.\d+)?$/.test(s) && Number.isFinite(numOnly)) {
    const serialIso = excelSerialToIso(numOnly);
    if (serialIso) return serialIso;
  }

  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const idDateMatch = s.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (idDateMatch && MONTH_NAME_MAP[idDateMatch[2]]) {
    const day = String(Number(idDateMatch[1])).padStart(2, '0');
    const month = String(MONTH_NAME_MAP[idDateMatch[2]]).padStart(2, '0');
    return `${idDateMatch[3]}-${month}-${day}`;
  }

  return fallbackIso;
}

function detectPeriodFromText(text: string): { bulan?: number; tahun?: number } {
  const lower = text.toLowerCase();
  let bulan: number | undefined;
  let tahun: number | undefined;
  const yearMatch = lower.match(/\b(202\d|203\d)\b/);
  if (yearMatch) tahun = Number(yearMatch[1]);
  for (const [key, val] of Object.entries(MONTH_NAME_MAP)) {
    if (new RegExp(`\\b${key}\\b`, 'i').test(lower)) {
      bulan = val;
      break;
    }
  }
  return { bulan, tahun };
}

function cleanStr(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSummaryLabel(text: string): boolean {
  const l = text.toLowerCase().trim();
  if (!l) return false;
  return (
    l === 'total' ||
    l.startsWith('total ') ||
    l.startsWith('jumlah ') ||
    l === 'jumlah' ||
    l.startsWith('subtotal') ||
    l.startsWith('grand total') ||
    l === 'saldo akhir' ||
    l === 'total saldo'
  );
}

function isStrictNumericText(s: string): boolean {
  const trimmed = s.trim();
  if (!trimmed) return false;
  return /^(?:rp\.?\s*)?-?\(?[\d.,]+\)?$/i.test(trimmed);
}

function normalizeExpenseCategory(raw: string, uraianHint = ''): string {
  const l = raw.toLowerCase();
  if (l === 'jaringan' || l.includes('pengeluaran jaringan')) return 'Jaringan';
  if (l === 'instalasi' || l.includes('pengeluaran instalasi')) return 'Instalasi';
  if (l === 'kantor' || l.includes('pengeluaran kantor') || l.includes('kantor & aset')) return 'Kantor';
  const div = classifyExpenseDivision(raw, uraianHint);
  return EXPENSE_DIVISION_META[div].shortLabel;
}

function detectUnitCode(text: string): string | null {
  const upper = text.toUpperCase();
  for (const code of KNOWN_FLEET_CODES) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|[^A-Z0-9])${escaped}(?:$|[^A-Z0-9])`, 'i').test(upper)) {
      return code;
    }
  }
  return null;
}

function isSmallSeqInteger(val: unknown): number | null {
  if (typeof val === 'number') {
    if (Number.isInteger(val) && val >= 1 && val <= 300) return val;
    return null;
  }
  const s = cleanStr(val);
  if (/^\d{1,3}$/.test(s)) {
    const n = Number(s);
    if (n >= 1 && n <= 300) return n;
  }
  return null;
}

/**
 * Smart Multi-Block Extractor untuk UPDATA MATERIAL PT.SMSI
 * Mendukung 3 tabel berdampingan (kolom B-C, E-F, H-I + Minimal Stok/Satuan)
 * maupun tabel tunggal standar.
 */
function parseMaterialSheet(rows: unknown[][], result: ParsedSmsiWorkbook): void {
  interface MatBlock {
    startCol: number;
    endCol: number;
    noCol?: number;
    kodeCol?: number;
    nameCol: number;
    satuanCol?: number;
    qtyCol?: number;
    minCol?: number;
    hargaCol?: number;
    lokasiCol?: number;
  }

  const maxCols = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);
  let headerRowIdx = -1;
  let blocks: MatBlock[] = [];

  // Pass 1: Cari baris header yang memiliki 1 atau 3 blok tabel berdampingan
  for (let r = 0; r < Math.min(rows.length, 25); r += 1) {
    const cells = (rows[r] || []).map((c) => cleanStr(c).toLowerCase());
    const nameCols: number[] = [];
    cells.forEach((txt, c) => {
      if (
        /^(nama material|nama barang|jenis material|uraian material|material|nama)$/i.test(txt) ||
        txt.includes('nama material')
      ) {
        nameCols.push(c);
      }
    });

    if (nameCols.length > 0) {
      headerRowIdx = r;
      blocks = nameCols.map((nameCol, bIdx) => {
        const prevCol = bIdx === 0 ? 0 : Math.max(0, nameCols[bIdx - 1] + 1);
        const startCol = Math.max(
          prevCol,
          nameCol > 0 && /^(no|no\.|kode)$/i.test(cells[nameCol - 1] || '')
            ? nameCol - 1
            : nameCol > 1 && /^(no|no\.)$/i.test(cells[nameCol - 2] || '')
              ? nameCol - 2
              : nameCol
        );
        const nextAnchor =
          bIdx + 1 < nameCols.length
            ? nameCols[bIdx + 1] -
              (/^(no|no\.|kode)$/i.test(cells[nameCols[bIdx + 1] - 1] || '') ? 1 : 0)
            : maxCols;
        const endCol = Math.max(nameCol, nextAnchor - 1);

        const blk: MatBlock = {
          startCol,
          endCol,
          nameCol,
        };

        for (let c = startCol; c <= endCol; c += 1) {
          const h = cells[c] || '';
          if (!h) continue;
          if (/^(no|no\.)$/.test(h) && blk.noCol === undefined) blk.noCol = c;
          else if (/kode/.test(h) && blk.kodeCol === undefined) blk.kodeCol = c;
          else if (/satuan|unit|uom/.test(h) && blk.satuanCol === undefined) blk.satuanCol = c;
          else if (/min|minimal|minimum|batas/.test(h) && blk.minCol === undefined) blk.minCol = c;
          else if (
            (/jumlah|jml|stok|qty|sisa|saldo|tersedia/.test(h) || h === 'total') &&
            !/min/.test(h) &&
            blk.qtyCol === undefined
          ) {
            blk.qtyCol = c;
          } else if (/harga/.test(h) && blk.hargaCol === undefined) blk.hargaCol = c;
          else if (/lokasi|gudang/.test(h) && blk.lokasiCol === undefined) blk.lokasiCol = c;
        }
        if (blk.qtyCol === undefined && nameCol + 1 <= endCol) {
          blk.qtyCol = nameCol + 1;
        }
        return blk;
      });
      break;
    }
  }

  const capturedByName = new Map<string, ParsedMaterialRow & { seq: number }>();
  const addMaterialEntry = (entry: ParsedMaterialRow & { seq: number }) => {
    const key = entry.nama_material.toLowerCase();
    const existing = capturedByName.get(key);
    if (!existing) {
      capturedByName.set(key, entry);
    } else if (entry.stok_saat_ini > existing.stok_saat_ini && existing.stok_saat_ini === 0) {
      capturedByName.set(key, entry);
    }
  };

  if (blocks.length > 0 && headerRowIdx !== -1) {
    for (let r = headerRowIdx + 1; r < rows.length; r += 1) {
      const row = rows[r] || [];
      for (const blk of blocks) {
        const nama = cleanStr(row[blk.nameCol]);
        if (
          !nama ||
          nama.length < 2 ||
          isSummaryLabel(nama) ||
          isStrictNumericText(nama) ||
          /^(no|nama material|nama barang|jumlah|stok)$/i.test(nama)
        ) {
          continue;
        }
        const seqVal =
          blk.noCol !== undefined ? isSmallSeqInteger(row[blk.noCol]) : null;

        let qty = blk.qtyCol !== undefined ? Math.max(0, parseIdNumber(row[blk.qtyCol])) : 0;
        let minStock = blk.minCol !== undefined ? Math.max(0, parseIdNumber(row[blk.minCol])) : -1;
        let satuan = blk.satuanCol !== undefined ? cleanStr(row[blk.satuanCol]) : '';

        // Jika qtyCol tidak sengaja menunjuk kolom satuan, geser ke angka di sebelah kanannya
        if (!satuan && blk.qtyCol !== undefined && UNIT_PATTERN.test(cleanStr(row[blk.qtyCol]))) {
          satuan = cleanStr(row[blk.qtyCol]);
          if (blk.qtyCol + 1 <= blk.endCol) {
            qty = Math.max(0, parseIdNumber(row[blk.qtyCol + 1]));
          }
        }
        if (minStock < 0) {
          minStock = Math.max(5, Math.round(qty * 0.15));
        }
        const harga = blk.hargaCol !== undefined ? Math.max(0, parseIdNumber(row[blk.hargaCol])) : 0;
        const lokasi =
          (blk.lokasiCol !== undefined ? cleanStr(row[blk.lokasiCol]) : '') ||
          'Gudang Utama PT SMSI';
        const rawKode = blk.kodeCol !== undefined ? cleanStr(row[blk.kodeCol]) : '';
        const seq = seqVal ?? capturedByName.size + 1;
        const kode = rawKode || `MAT-${String(seq).padStart(3, '0')}`;

        addMaterialEntry({
          seq,
          kode_material: kode.toUpperCase(),
          nama_material: nama,
          satuan: satuan || 'Pcs',
          stok_saat_ini: qty,
          stok_minimum: minStock,
          harga_satuan_terakhir: harga,
          lokasi_gudang: lokasi,
        });
      }
    }
  }

  // Pass 2: Pattern-based scanner (NO [1..200], NAMA MATERIAL [teks], JUMLAH [angka], opsional MIN)
  // Menangkap seluruh baris di kolom B-C, E-F, H-I bahkan bila header berbeda / tergabung
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length - 1; c += 1) {
      const seq = isSmallSeqInteger(row[c]);
      if (seq === null) continue;
      const nama = cleanStr(row[c + 1]);
      if (
        !nama ||
        nama.length < 2 ||
        isStrictNumericText(nama) ||
        isSummaryLabel(nama) ||
        /^(nama|no|tanggal|tgl|uraian|keterangan|jumlah|stok|minimal|satuan)$/i.test(nama)
      ) {
        continue;
      }

      // Cari nilai jumlah/satuan/min stok di 1..3 sel sebelah kanan sebelum blok NO berikutnya
      let satuan = '';
      const nums: number[] = [];
      for (let offset = 2; offset <= 4 && c + offset < row.length; offset += 1) {
        const cell = row[c + offset];
        const cellStr = cleanStr(cell);
        if (!cellStr) continue;
        // Stop bila ketemu blok nomor urut berikutnya dengan nama material di kanannya
        const nextSeq = isSmallSeqInteger(cell);
        if (
          nextSeq !== null &&
          offset >= 2 &&
          c + offset + 1 < row.length &&
          cleanStr(row[c + offset + 1]).length >= 2 &&
          !isStrictNumericText(cleanStr(row[c + offset + 1])) &&
          !UNIT_PATTERN.test(cleanStr(row[c + offset + 1]))
        ) {
          break;
        }
        if (UNIT_PATTERN.test(cellStr) && !satuan) {
          satuan = cellStr;
          continue;
        }
        if (typeof cell === 'number' || isStrictNumericText(cellStr)) {
          nums.push(Math.max(0, parseIdNumber(cell)));
        }
      }

      if (nums.length > 0 || capturedByName.has(nama.toLowerCase())) {
        const qty = nums[0] ?? 0;
        const minStock = nums.length >= 2 ? nums[1] : Math.max(5, Math.round(qty * 0.15));
        addMaterialEntry({
          seq,
          kode_material: `MAT-${String(seq).padStart(3, '0')}`,
          nama_material: nama,
          satuan: satuan || 'Pcs',
          stok_saat_ini: qty,
          stok_minimum: minStock,
          harga_satuan_terakhir: 0,
          lokasi_gudang: 'Gudang Utama PT SMSI',
        });
      }
    }
  }

  const sorted = Array.from(capturedByName.values()).sort((a, b) => a.seq - b.seq);
  for (const item of sorted) {
    result.materialRows.push({
      kode_material: item.kode_material,
      nama_material: item.nama_material,
      satuan: item.satuan,
      stok_saat_ini: item.stok_saat_ini,
      stok_minimum: item.stok_minimum,
      harga_satuan_terakhir: item.harga_satuan_terakhir,
      lokasi_gudang: item.lokasi_gudang,
    });
  }
}

type BlockKind =
  | 'PEMASUKAN'
  | 'PENGELUARAN'
  | 'PIUTANG'
  | 'ARMADA'
  | 'ALAT_KERJA'
  | 'NOTA_MATERIAL'
  | 'REKENING';

interface HorizontalSubBlock {
  startCol: number;
  endCol: number;
  kind: BlockKind;
  sectionLabel: string;
  rekeningHint: CanonicalRekeningKey | null;
  cols: {
    no?: number;
    tanggal?: number;
    kepada?: number;
    uraian?: number;
    keterangan?: number;
    lokasi?: number;
    kategori?: number;
    rekening?: number;
    jumlah?: number;
    masuk?: number;
    keluar?: number;
    jaringan?: number;
    instalasi?: number;
    kantor?: number;
    terbayar?: number;
    sisa?: number;
    jatuh_tempo?: number;
    unit?: number;
    bengkel?: number;
    satuan?: number;
    qty?: number;
  };
}

function classifySectionText(txt: string): { kind: BlockKind; label: string } | null {
  const l = txt.toLowerCase();
  if (/pemasukan|kas masuk|penerimaan|pendapatan/i.test(l)) {
    return { kind: 'PEMASUKAN', label: 'Pemasukan Operasional' };
  }
  if (/piutang|tagihan|daftar piutang/i.test(l)) {
    return { kind: 'PIUTANG', label: 'Piutang' };
  }
  if (/nota material/i.test(l)) {
    return { kind: 'NOTA_MATERIAL', label: 'Material' };
  }
  if (/alat kerja/i.test(l)) {
    return { kind: 'ALAT_KERJA', label: 'Armada & Alat Kerja' };
  }
  if (/armada|servis kendaraan|perawatan kendaraan/i.test(l)) {
    return { kind: 'ARMADA', label: 'Armada & Alat Kerja' };
  }
  if (/^jaringan$|biaya jaringan|pengeluaran jaringan/i.test(l)) {
    return { kind: 'PENGELUARAN', label: 'Jaringan' };
  }
  if (/^instalasi$|biaya instalasi|pengeluaran instalasi/i.test(l)) {
    return { kind: 'PENGELUARAN', label: 'Instalasi' };
  }
  if (/^kantor$|biaya kantor|pengeluaran kantor|operasional kantor/i.test(l)) {
    return { kind: 'PENGELUARAN', label: 'Kantor' };
  }
  if (/pengeluaran|biaya operasional|rincian keluar/i.test(l)) {
    return { kind: 'PENGELUARAN', label: 'Operasional' };
  }
  if (/saldo rekening|posisi kas|daftar rekening/i.test(l)) {
    return { kind: 'REKENING', label: 'Rekening' };
  }
  return null;
}

function isHeaderKeywordCell(hl: string): boolean {
  return (
    /^(no|no\.|tgl|tanggal|kepada|pihak|klien|uraian|keterangan|deskripsi|item|nama|material|alat|unit|armada|jumlah|nominal|nilai|total|masuk|keluar|jaringan|instalasi|kantor|bengkel|toko|supplier|satuan|qty|status|jatuh tempo|invoice)$/.test(
      hl
    ) ||
    hl.includes('tanggal') ||
    hl.includes('uraian') ||
    hl.includes('keterangan') ||
    hl.includes('nominal') ||
    hl.includes('jumlah') ||
    hl.includes('jatuh tempo')
  );
}

/**
 * Smart Multi-Block Extractor untuk ARUS KEUANGAN PUSAT serta ARMADA, ALAT KERJA & NOTA MATERIAL.
 * Mendeteksi blok horizontal berdampingan maupun bertumpuk vertikal dengan pemetaan section per kolom.
 */
function parseMultiBlockFinancialSheet(
  rows: unknown[][],
  defaultDate: string,
  sheetDefaultKind: BlockKind,
  result: ParsedSmsiWorkbook
): void {
  const rekBalanceMap = new Map<CanonicalRekeningKey, ParsedRekeningBalance>();
  for (const spec of PT_SMSI_CANONICAL_REKENING) {
    const prev = result.rekeningBalances.find((x) => x.key === spec.key);
    rekBalanceMap.set(
      spec.key,
      prev
        ? { ...prev }
        : {
            key: spec.key,
            nama_bank: spec.nama_bank,
            nomor_rekening: spec.nomor_rekening,
            jenis: spec.jenis,
            saldo_awal: 0,
            saldo_berjalan: 0,
          }
    );
  }

  const maxCols = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);

  // Tahap A: Pindai seluruh saldo rekening (termasuk pola SALDO AWAL pada baris yang sama atau tepat di bawah header bank)
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c += 1) {
      const cellTxt = cleanStr(row[c]);
      if (!cellTxt || cellTxt.length > 65) continue;
      const rekKey = matchCanonicalRekeningKey(cellTxt);
      if (!rekKey) continue;

      const rowTextLower = row.map((x) => cleanStr(x).toLowerCase()).join(' ');
      const isTrxLine =
        /\b(transfer|bayar|beli|dari|untuk|nota|invoice)\b/.test(rowTextLower) &&
        !rowTextLower.includes('saldo');
      if (isTrxLine) continue;

      // 1. Cek angka saldo di kanan pada baris yang sama
      const rightNums: number[] = [];
      for (let nc = c + 1; nc <= Math.min(row.length - 1, c + 5); nc += 1) {
        const val = parseIdNumber(row[nc]);
        if (val > 0) rightNums.push(val);
      }

      if (rightNums.length > 0) {
        const entry = rekBalanceMap.get(rekKey)!;
        if (rightNums.length >= 2) {
          entry.saldo_awal = rightNums[0];
          entry.saldo_berjalan = rightNums[rightNums.length - 1];
        } else if (rowTextLower.includes('saldo awal')) {
          entry.saldo_awal = rightNums[0];
          if (entry.saldo_berjalan === 0) entry.saldo_berjalan = rightNums[0];
        } else {
          entry.saldo_berjalan = rightNums[0];
          if (entry.saldo_awal === 0) entry.saldo_awal = rightNums[0];
        }
      } else {
        // 2. Cek blok vertikal di bawah judul bank: cari baris "SALDO AWAL" / "SALDO AKHIR" di kolom [c..c+4]
        const entry = rekBalanceMap.get(rekKey)!;
        for (let nr = r + 1; nr <= Math.min(rows.length - 1, r + 8); nr += 1) {
          const subRow = rows[nr] || [];
          const subSpanTxt = subRow
            .slice(Math.max(0, c - 1), Math.min(subRow.length, c + 4))
            .map((x) => cleanStr(x).toLowerCase())
            .join(' ');
          if (!subSpanTxt) continue;
          if (matchCanonicalRekeningKey(subSpanTxt) && nr > r + 1) break;

          const spanNums: number[] = [];
          for (let sc = Math.max(0, c); sc <= Math.min(subRow.length - 1, c + 4); sc += 1) {
            const val = parseIdNumber(subRow[sc]);
            if (val > 0) spanNums.push(val);
          }

          if (subSpanTxt.includes('saldo awal') && spanNums.length > 0) {
            entry.saldo_awal = spanNums[spanNums.length - 1];
            if (entry.saldo_berjalan === 0) entry.saldo_berjalan = entry.saldo_awal;
          } else if (
            (subSpanTxt.includes('saldo akhir') || subSpanTxt.includes('sisa saldo')) &&
            spanNums.length > 0
          ) {
            entry.saldo_berjalan = spanNums[spanNums.length - 1];
          }
        }
      }
    }
  }

  result.rekeningBalances = Array.from(rekBalanceMap.values());

  // Tahap B: Ekstraksi Sub-Tabel Multi-Blok Berdampingan & Bertumpuk
  const sectionHintByCol = new Map<
    number,
    { kind: BlockKind; label: string; rekHint: CanonicalRekeningKey | null }
  >();
  let activeBlocks: HorizontalSubBlock[] = [];
  const seenNoteMats = new Set(result.materialRows.map((m) => m.nama_material.toLowerCase()));

  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r] || [];
    const textCells = row.map((c) => cleanStr(c));

    // Update peta judul section per kolom (misal row di atas header berisi "JARINGAN", "INSTALASI", "KANTOR", "PIUTANG", "PEMASUKAN OPERASIONAL")
    let rowHasSectionTitles = false;
    textCells.forEach((txt, colIdx) => {
      if (!txt) return;
      const cls = classifySectionText(txt);
      const rekHint = matchCanonicalRekeningKey(txt);
      if (cls && !isHeaderKeywordCell(txt.toLowerCase())) {
        rowHasSectionTitles = true;
        for (let span = colIdx; span < Math.min(maxCols, colIdx + 5); span += 1) {
          sectionHintByCol.set(span, {
            kind: cls.kind,
            label: cls.label,
            rekHint,
          });
        }
      } else if (rekHint && txt.length <= 45) {
        const prev = sectionHintByCol.get(colIdx);
        sectionHintByCol.set(colIdx, {
          kind: prev?.kind || sheetDefaultKind,
          label: prev?.label || 'Operasional',
          rekHint,
        });
      }
    });

    // Cek apakah baris ini mengandung header kolom tabel (bisa 1 blok atau 2-4 blok berdampingan!)
    const headerPositions: Array<{ col: number; key: string; raw: string }> = [];
    textCells.forEach((txt, c) => {
      const hl = txt.toLowerCase();
      if (!hl || hl.length > 35) return;
      if (!isHeaderKeywordCell(hl)) return;

      let key = 'other';
      if (/^(no|no\.)$/.test(hl)) key = 'no';
      else if (hl === 'tgl' || hl.includes('tanggal')) key = 'tanggal';
      else if (/^(kepada|pihak|klien|pelanggan)$/.test(hl) || hl.includes('kepada')) key = 'kepada';
      else if (hl.includes('uraian') || hl.includes('deskripsi') || /^(item|nama barang|nama alat|pekerjaan)$/.test(hl)) key = 'uraian';
      else if (hl.includes('keterangan') || hl.includes('catatan')) key = 'keterangan';
      else if (hl.includes('lokasi') || hl.includes('proyek')) key = 'lokasi';
      else if (hl.includes('kategori') || hl.includes('divisi') || hl.includes('jenis')) key = 'kategori';
      else if (hl.includes('rekening') || hl.includes('bank') || hl.includes('sumber')) key = 'rekening';
      else if (hl.includes('masuk') || hl.includes('pemasukan') || hl.includes('kredit')) key = 'masuk';
      else if (hl.includes('keluar') || hl.includes('pengeluaran') || hl.includes('debet')) key = 'keluar';
      else if (hl === 'jaringan') key = 'jaringan';
      else if (hl === 'instalasi') key = 'instalasi';
      else if (hl === 'kantor') key = 'kantor';
      else if (hl.includes('jatuh tempo')) key = 'jatuh_tempo';
      else if (hl.includes('terbayar') || hl.includes('dibayar')) key = 'terbayar';
      else if (hl === 'sisa' || hl.includes('sisa piutang')) key = 'sisa';
      else if (hl.includes('unit') || hl.includes('armada') || hl.includes('kendaraan')) key = 'unit';
      else if (hl.includes('bengkel') || hl.includes('toko') || hl.includes('supplier') || hl.includes('vendor')) key = 'bengkel';
      else if (hl.includes('satuan')) key = 'satuan';
      else if (hl === 'qty' || hl === 'vol' || hl === 'volume') key = 'qty';
      else if (hl.includes('jumlah') || hl.includes('nominal') || hl.includes('nilai') || hl === 'total' || hl.includes('biaya') || hl.includes('harga')) key = 'jumlah';

      if (key !== 'other') {
        headerPositions.push({ col: c, key, raw: hl });
      }
    });

    // Tentukan apakah baris ini benar-benar baris header tabel (minimal punya kolom jumlah/nominal/masuk/keluar atau kepada+tanggal)
    const hasMetricHeader = headerPositions.some((p) =>
      ['jumlah', 'masuk', 'keluar', 'jaringan', 'instalasi', 'kantor'].includes(p.key)
    );
    const hasTextHeader =
      headerPositions.some((p) =>
        ['tanggal', 'kepada', 'uraian', 'keterangan', 'unit'].includes(p.key)
      ) ||
      (headerPositions.some((p) => p.key === 'no') &&
        headerPositions.some((p) =>
          ['keluar', 'masuk', 'jaringan', 'instalasi', 'kantor'].includes(p.key)
        ));

    if (hasMetricHeader && hasTextHeader) {
      // Pecah headerPositions menjadi blok-blok independen ketika terjadi gap >= 2 kolom kosong ATAU pengulangan kolom anchor (no / tanggal / kepada / uraian)
      const groups: Array<Array<{ col: number; key: string; raw: string }>> = [];
      let curGroup: Array<{ col: number; key: string; raw: string }> = [];
      const seenKeysInCur = new Set<string>();

      for (const pos of headerPositions) {
        const prev = curGroup[curGroup.length - 1];
        const hasGap = prev ? pos.col - prev.col > 2 : false;
        const repeatsAnchor =
          seenKeysInCur.has(pos.key) &&
          ['no', 'tanggal', 'kepada', 'uraian', 'unit', 'jumlah'].includes(pos.key);

        if (curGroup.length > 0 && (hasGap || repeatsAnchor)) {
          groups.push(curGroup);
          curGroup = [];
          seenKeysInCur.clear();
        }
        curGroup.push(pos);
        seenKeysInCur.add(pos.key);
      }
      if (curGroup.length > 0) groups.push(curGroup);

      activeBlocks = groups.map((grp, idx) => {
        const startCol = grp[0].col;
        const nextGrpStart = idx + 1 < groups.length ? groups[idx + 1][0].col : maxCols;
        const endCol = Math.min(nextGrpStart - 1, grp[grp.length - 1].col + 1);

        const hint = sectionHintByCol.get(startCol) ||
          sectionHintByCol.get(grp[0].col + 1) || {
            kind: sheetDefaultKind,
            label: sheetDefaultKind === 'ARMADA' ? 'Armada & Alat Kerja' : 'Operasional',
            rekHint: null,
          };

        const cols: HorizontalSubBlock['cols'] = {};
        for (const p of grp) {
          const k = p.key as keyof HorizontalSubBlock['cols'];
          if (cols[k] === undefined) cols[k] = p.col;
        }

        // Infer kind dari kolom spesifik blok ini sendiri (misal KEPADA -> PIUTANG)
        let kind: BlockKind = hint.kind;
        let label = hint.label;
        if (cols.kepada !== undefined) {
          kind = 'PIUTANG';
          label = 'Piutang';
        } else if (cols.unit !== undefined || cols.bengkel !== undefined) {
          kind = 'ARMADA';
          label = 'Armada & Alat Kerja';
        } else if (cols.jaringan !== undefined || cols.instalasi !== undefined || cols.kantor !== undefined) {
          kind = 'PENGELUARAN';
        } else if (cols.masuk !== undefined && cols.keluar === undefined) {
          kind = 'PEMASUKAN';
        }

        return {
          startCol,
          endCol,
          kind,
          sectionLabel: label,
          rekeningHint: hint.rekHint,
          cols,
        };
      });
      continue;
    }

    if (rowHasSectionTitles && activeBlocks.length === 0) continue;
    if (activeBlocks.length === 0) continue;

    const readStrictNumericCell = (colIdx: number | undefined): number => {
      if (colIdx === undefined || colIdx < 0) return 0;
      const rawVal = row[colIdx];
      if (typeof rawVal === 'number') {
        return Number.isFinite(rawVal) ? rawVal : 0;
      }
      const txt = textCells[colIdx] || '';
      return isStrictNumericText(txt) ? parseIdNumber(txt) : 0;
    };

    const readFallbackAmountFromBlock = (blk: HorizontalSubBlock): number => {
      if (blk.cols.jumlah !== undefined) {
        return Math.max(0, readStrictNumericCell(blk.cols.jumlah));
      }
      const excluded = new Set<number>();
      if (blk.cols.no !== undefined) excluded.add(blk.cols.no);
      if (blk.cols.tanggal !== undefined) excluded.add(blk.cols.tanggal);
      if (blk.cols.jatuh_tempo !== undefined) excluded.add(blk.cols.jatuh_tempo);
      if (blk.cols.qty !== undefined) excluded.add(blk.cols.qty);
      if (blk.cols.kepada !== undefined) excluded.add(blk.cols.kepada);
      if (blk.cols.uraian !== undefined) excluded.add(blk.cols.uraian);
      if (blk.cols.keterangan !== undefined) excluded.add(blk.cols.keterangan);
      if (blk.cols.unit !== undefined) excluded.add(blk.cols.unit);

      let best = 0;
      for (let c = blk.startCol; c <= blk.endCol; c += 1) {
        if (excluded.has(c)) continue;
        const val = readStrictNumericCell(c);
        if (val > best) best = val;
      }
      return Math.max(0, best);
    };

    // Ekstrak setiap blok horizontal secara independen pada baris r
    for (const blk of activeBlocks) {
      const sliceCells = textCells.slice(blk.startCol, blk.endCol + 1);
      const sliceJoined = sliceCells.filter(Boolean).join(' ').trim();
      if (!sliceJoined) continue;
      if (sliceCells.some((c) => isSummaryLabel(c))) continue;

      // Skip baris yang ternyata merupakan baris SALDO AWAL / SALDO AKHIR
      const sliceLower = sliceJoined.toLowerCase();
      if (sliceLower.includes('saldo awal') || sliceLower.includes('saldo akhir')) continue;

      // Jika di kolom blok ini muncul judul section baru tanpa header, update jenisnya
      const inlineSection =
        sliceCells.filter(Boolean).length <= 2 ? classifySectionText(sliceJoined) : null;
      if (inlineSection && !isStrictNumericText(sliceJoined)) {
        blk.kind = inlineSection.kind;
        blk.sectionLabel = inlineSection.label;
        continue;
      }

      const rowDate =
        blk.cols.tanggal !== undefined
          ? parseSpreadsheetDate(row[blk.cols.tanggal], defaultDate)
          : defaultDate;

      const rekFromCol =
        blk.cols.rekening !== undefined
          ? matchCanonicalRekeningKey(textCells[blk.cols.rekening])
          : null;
      const rekKey =
        rekFromCol || matchCanonicalRekeningKey(sliceJoined) || blk.rekeningHint || 'bni_direct';

      // 1. BLOK PIUTANG (KEPADA, TANGGAL, JUMLAH)
      if (blk.kind === 'PIUTANG' || blk.cols.kepada !== undefined) {
        const kepada =
          cleanStr(row[blk.cols.kepada ?? blk.cols.uraian ?? blk.startCol]) ||
          sliceCells.find((t) => t.length >= 2 && !isStrictNumericText(t) && !/^\d{1,3}$/.test(t)) ||
          '';
        const nominal = readFallbackAmountFromBlock(blk);
        if (!kepada || nominal <= 0 || isSummaryLabel(kepada)) continue;

        const terbayar = blk.cols.terbayar !== undefined ? Math.max(0, readStrictNumericCell(blk.cols.terbayar)) : 0;
        const sisa =
          blk.cols.sisa !== undefined
            ? Math.max(0, readStrictNumericCell(blk.cols.sisa))
            : Math.max(0, nominal - terbayar);
        const jatuhTempo =
          blk.cols.jatuh_tempo !== undefined
            ? parseSpreadsheetDate(row[blk.cols.jatuh_tempo], rowDate)
            : rowDate;
        const proyek =
          cleanStr(row[blk.cols.lokasi ?? blk.cols.keterangan ?? -1]) || 'Pekerjaan PT SMSI';

        result.piutangRows.push({
          tanggal: rowDate,
          nama_pihak: kepada,
          nomor_invoice: `INV-${result.tahun}-${String(result.piutangRows.length + 1).padStart(3, '0')}`,
          proyek,
          total_piutang: nominal,
          terbayar,
          sisa_piutang: sisa,
          jatuh_tempo: jatuhTempo,
          status: sisa <= 0 ? 'Lunas' : terbayar > 0 ? 'Sebagian' : 'Belum Lunas',
          keterangan: cleanStr(row[blk.cols.keterangan ?? -1]) || `Piutang ${kepada}`,
        });
        continue;
      }

      // 2. BLOK MULTI-KATEGORI (JARINGAN | INSTALASI | KANTOR dalam 1 tabel)
      if (
        blk.cols.jaringan !== undefined ||
        blk.cols.instalasi !== undefined ||
        blk.cols.kantor !== undefined
      ) {
        const uraian =
          cleanStr(row[blk.cols.uraian ?? blk.cols.keterangan ?? -1]) ||
          sliceCells.find((t) => t.length >= 2 && !isStrictNumericText(t) && !/^\d{1,3}$/.test(t)) ||
          `Pengeluaran #${r + 1}`;
        const lokasi =
          cleanStr(row[blk.cols.lokasi ?? -1]) || 'Kantor & Lapangan PT SMSI';
        const jVal = blk.cols.jaringan !== undefined ? Math.max(0, readStrictNumericCell(blk.cols.jaringan)) : 0;
        const iVal = blk.cols.instalasi !== undefined ? Math.max(0, readStrictNumericCell(blk.cols.instalasi)) : 0;
        const kVal = blk.cols.kantor !== undefined ? Math.max(0, readStrictNumericCell(blk.cols.kantor)) : 0;

        if (jVal > 0) {
          result.pengeluaranRows.push({
            tanggal: rowDate,
            kategori: 'Jaringan',
            uraian,
            lokasi_proyek: lokasi,
            nominal: jVal,
            status: 'Dibayar',
            rekening_key: rekKey,
          });
        }
        if (iVal > 0) {
          result.pengeluaranRows.push({
            tanggal: rowDate,
            kategori: 'Instalasi',
            uraian,
            lokasi_proyek: lokasi,
            nominal: iVal,
            status: 'Dibayar',
            rekening_key: rekKey,
          });
        }
        if (kVal > 0) {
          result.pengeluaranRows.push({
            tanggal: rowDate,
            kategori: 'Kantor',
            uraian,
            lokasi_proyek: lokasi,
            nominal: kVal,
            status: 'Dibayar',
            rekening_key: rekKey,
          });
        }
        continue;
      }

      // 3. BLOK PEMASUKAN / PENGELUARAN / ARMADA / ALAT KERJA / NOTA MATERIAL
      const masukVal = blk.cols.masuk !== undefined ? Math.max(0, readStrictNumericCell(blk.cols.masuk)) : 0;
      const keluarVal = blk.cols.keluar !== undefined ? Math.max(0, readStrictNumericCell(blk.cols.keluar)) : 0;
      const jumlahVal = readFallbackAmountFromBlock(blk);

      const unitFromCol = blk.cols.unit !== undefined ? detectUnitCode(textCells[blk.cols.unit] || '') : null;
      const unitCode = unitFromCol || detectUnitCode(sliceJoined);

      const uraianCol =
        blk.cols.uraian ??
        blk.cols.keterangan ??
        (blk.cols.keluar !== undefined &&
        typeof row[blk.cols.keluar] !== 'number' &&
        !isStrictNumericText(textCells[blk.cols.keluar] || '')
          ? blk.cols.keluar
          : blk.cols.masuk !== undefined &&
            typeof row[blk.cols.masuk] !== 'number' &&
            !isStrictNumericText(textCells[blk.cols.masuk] || '')
          ? blk.cols.masuk
          : -1);

      const uraian =
        cleanStr(row[uraianCol]) ||
        sliceCells.find((t) => t.length >= 2 && !isStrictNumericText(t) && !/^\d{1,3}$/.test(t)) ||
        '';
      if (!uraian || isSummaryLabel(uraian)) continue;

      const bengkel =
        cleanStr(row[blk.cols.bengkel ?? blk.cols.lokasi ?? -1]) ||
        'Mitra / Vendor PT SMSI';

      if (blk.kind === 'PEMASUKAN' || masukVal > 0) {
        const nom = masukVal > 0 ? masukVal : jumlahVal;
        if (nom > 0) {
          result.arusKasRows.push({
            tanggal: rowDate,
            rekening_key: rekKey,
            tipe: 'MASUK',
            kategori:
              cleanStr(row[blk.cols.kategori ?? -1]) || blk.sectionLabel || 'Pemasukan Operasional',
            nominal: nom,
            keterangan: uraian,
          });
        }
      }

      if (blk.kind !== 'PEMASUKAN' || keluarVal > 0) {
        const biaya = keluarVal > 0 ? keluarVal : blk.kind === 'PEMASUKAN' ? 0 : jumlahVal;
        if (unitCode && (blk.kind === 'ARMADA' || sheetDefaultKind === 'ARMADA' || biaya > 0)) {
          result.servisArmadaRows.push({
            unit_code: unitCode,
            tanggal: rowDate,
            jenis_servis: uraian,
            bengkel_vendor: bengkel,
            biaya,
            keterangan: sliceJoined,
          });
        }

        if (biaya > 0) {
          const catRaw = cleanStr(row[blk.cols.kategori ?? -1]);
          const divLabel =
            blk.sectionLabel === 'Jaringan' ||
            blk.sectionLabel === 'Instalasi' ||
            blk.sectionLabel === 'Kantor'
              ? blk.sectionLabel
              : normalizeExpenseCategory(catRaw || blk.sectionLabel, uraian);
          const kategori = unitCode
            ? 'Jaringan'
            : divLabel;

          result.pengeluaranRows.push({
            tanggal: rowDate,
            kategori,
            uraian: unitCode ? `[${unitCode}] ${uraian}` : uraian,
            lokasi_proyek: bengkel,
            nominal: biaya,
            status: 'Dibayar',
            rekening_key: rekKey,
            keterangan: sliceJoined,
          });
        }

        // Jika blok NOTA MATERIAL memiliki qty + nama material yang belum terdata di UPDATA MATERIAL, catat sebagai material_jaringan fallback
        if (blk.kind === 'NOTA_MATERIAL' && blk.cols.qty !== undefined) {
          const qtyVal = Math.max(0, parseIdNumber(row[blk.cols.qty]));
          const normName = uraian.toLowerCase();
          if (qtyVal > 0 && !seenNoteMats.has(normName)) {
            seenNoteMats.add(normName);
            result.materialRows.push({
              kode_material: `MAT-N${String(result.materialRows.length + 1).padStart(3, '0')}`,
              nama_material: uraian,
              satuan: cleanStr(row[blk.cols.satuan ?? -1]) || 'Pcs',
              stok_saat_ini: qtyVal,
              stok_minimum: Math.max(2, Math.round(qtyVal * 0.15)),
              harga_satuan_terakhir: biaya > 0 && qtyVal > 0 ? Math.round(biaya / qtyVal) : 0,
              lokasi_gudang: 'Gudang Utama PT SMSI',
            });
          }
        }
      }
    }
  }
}

/**
 * Smart Multi-Block Extractor untuk GAJI & UANG MAKAN
 * Mendukung tabel berdampingan (Gaji Pokok + Lembur + Uang Makan + BBM + Potongan)
 */
function parseGajiMakanSheet(rows: unknown[][], result: ParsedSmsiWorkbook): void {
  const maxCols = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);

  interface GajiBlock {
    startCol: number;
    endCol: number;
    nikCol?: number;
    nameCol: number;
    jabatanCol?: number;
    divisiCol?: number;
    hpCol?: number;
    gajiPokokCol?: number;
    tunjanganCol?: number;
    lemburCol?: number;
    uangMakanCol?: number;
    bbmCol?: number;
    potonganCol?: number;
    totalCol?: number;
    statusCol?: number;
  }

  let headerRowIdx = -1;
  let blocks: GajiBlock[] = [];

  for (let r = 0; r < Math.min(rows.length, 25); r += 1) {
    const cells = (rows[r] || []).map((c) => cleanStr(c).toLowerCase());
    const periodInfo = detectPeriodFromText(cells.join(' '));
    if (periodInfo.bulan) result.bulan = periodInfo.bulan;
    if (periodInfo.tahun) result.tahun = periodInfo.tahun;

    const nameCols: number[] = [];
    cells.forEach((c, idx) => {
      if (/^nama$|nama karyawan|nama pekerja|karyawan|personel/.test(c)) {
        nameCols.push(idx);
      }
    });

    if (
      nameCols.length > 0 &&
      cells.some((c) => /gaji|upah|makan|bbm|lembur|total|jabatan|pokok/.test(c))
    ) {
      headerRowIdx = r;
      blocks = nameCols.map((nameCol, bIdx) => {
        const prevCol = bIdx === 0 ? 0 : nameCols[bIdx - 1] + 1;
        const startCol = Math.max(
          prevCol,
          nameCol > 0 && /^(no|no\.|nik)$/i.test(cells[nameCol - 1] || '') ? nameCol - 1 : nameCol
        );
        const endCol =
          bIdx + 1 < nameCols.length ? Math.max(nameCol, nameCols[bIdx + 1] - 2) : maxCols - 1;

        const blk: GajiBlock = { startCol, endCol, nameCol };
        for (let c = startCol; c <= endCol; c += 1) {
          const h = cells[c] || '';
          if (!h) continue;
          if (/nik|kode/.test(h) && blk.nikCol === undefined) blk.nikCol = c;
          else if (/jabatan|posisi|role|tugas/.test(h) && blk.jabatanCol === undefined) blk.jabatanCol = c;
          else if (/divisi|tim|bagian/.test(h) && blk.divisiCol === undefined) blk.divisiCol = c;
          else if (/hp|telp|wa|phone/.test(h) && blk.hpCol === undefined) blk.hpCol = c;
          else if (/gaji pokok|^gaji$|^upah$|upah pokok/.test(h) && blk.gajiPokokCol === undefined) blk.gajiPokokCol = c;
          else if (/tunjangan/.test(h) && blk.tunjanganCol === undefined) blk.tunjanganCol = c;
          else if (/lembur/.test(h) && blk.lemburCol === undefined) blk.lemburCol = c;
          else if (/uang makan|^makan$/.test(h) && blk.uangMakanCol === undefined) blk.uangMakanCol = c;
          else if (/bbm|bensin|solar|transport/.test(h) && blk.bbmCol === undefined) blk.bbmCol = c;
          else if (/potongan|kasbon/.test(h) && blk.potonganCol === undefined) blk.potonganCol = c;
          else if (/total bersih|total gaji|thp|^total$|jumlah diterima/.test(h) && blk.totalCol === undefined) blk.totalCol = c;
          else if (/status/.test(h) && blk.statusCol === undefined) blk.statusCol = c;
        }
        return blk;
      });
      break;
    }
  }

  if (headerRowIdx === -1 || blocks.length === 0) return;

  const byEmpName = new Map<string, ParsedKaryawanGajiRow>();

  for (let r = headerRowIdx + 1; r < rows.length; r += 1) {
    const row = rows[r] || [];
    for (const blk of blocks) {
      const nama = cleanStr(row[blk.nameCol]);
      if (
        !nama ||
        nama.length < 2 ||
        isSummaryLabel(nama) ||
        isStrictNumericText(nama) ||
        /^nama/i.test(nama)
      ) {
        continue;
      }

      const keyLower = nama.toLowerCase();
      const nik =
        (blk.nikCol !== undefined ? cleanStr(row[blk.nikCol]) : '') ||
        `SMSI-${String(byEmpName.size + 1).padStart(3, '0')}`;
      const jabatan =
        (blk.jabatanCol !== undefined ? cleanStr(row[blk.jabatanCol]) : '') || 'Teknisi Lapangan';
      const divisi =
        (blk.divisiCol !== undefined ? cleanStr(row[blk.divisiCol]) : '') ||
        (/admin|keuangan|kantor|direktur|staff/i.test(jabatan)
          ? 'Kantor Pusat'
          : 'Operasional Jaringan');
      const noHp = blk.hpCol !== undefined ? cleanStr(row[blk.hpCol]) : '-';

      const gajiPokok = blk.gajiPokokCol !== undefined ? Math.max(0, parseIdNumber(row[blk.gajiPokokCol])) : 0;
      const tunjangan = blk.tunjanganCol !== undefined ? Math.max(0, parseIdNumber(row[blk.tunjanganCol])) : 0;
      const lembur = blk.lemburCol !== undefined ? Math.max(0, parseIdNumber(row[blk.lemburCol])) : 0;
      const uangMakan = blk.uangMakanCol !== undefined ? Math.max(0, parseIdNumber(row[blk.uangMakanCol])) : 0;
      const bbm = blk.bbmCol !== undefined ? Math.max(0, parseIdNumber(row[blk.bbmCol])) : 0;
      const potongan = blk.potonganCol !== undefined ? Math.max(0, parseIdNumber(row[blk.potonganCol])) : 0;
      const rawTotal = blk.totalCol !== undefined ? Math.max(0, parseIdNumber(row[blk.totalCol])) : 0;

      const statusRaw = blk.statusCol !== undefined ? cleanStr(row[blk.statusCol]).toLowerCase() : '';
      const statusGaji: ParsedKaryawanGajiRow['status_gaji'] =
        statusRaw.includes('setuju') || statusRaw.includes('acc')
          ? 'Disetujui'
          : 'Dibayar';

      const prev = byEmpName.get(keyLower);
      if (prev) {
        prev.gaji_pokok = Math.max(prev.gaji_pokok, gajiPokok);
        prev.tunjangan += tunjangan;
        prev.lembur += lembur;
        prev.uang_makan += uangMakan;
        prev.bbm += bbm;
        prev.potongan += potongan;
        prev.total_bersih = Math.max(
          prev.total_bersih,
          rawTotal > 0 ? rawTotal : Math.max(0, prev.gaji_pokok + prev.tunjangan + prev.lembur - prev.potongan)
        );
      } else {
        const computedNet = Math.max(0, gajiPokok + tunjangan + lembur - potongan);
        const totalBersih = rawTotal > 0 ? rawTotal : computedNet;
        byEmpName.set(keyLower, {
          nik: nik.toUpperCase(),
          nama,
          jabatan,
          divisi,
          no_hp: noHp || '-',
          gaji_pokok: gajiPokok > 0 ? gajiPokok : totalBersih,
          tunjangan,
          lembur,
          uang_makan: uangMakan,
          bbm,
          potongan,
          total_bersih: totalBersih > 0 ? totalBersih : gajiPokok,
          status_gaji: statusGaji,
        });
      }
    }
  }

  for (const emp of byEmpName.values()) {
    result.karyawanGajiRows.push(emp);
  }
}

export async function parseSmsiSpreadsheetFile(file: File): Promise<ParsedSmsiWorkbook> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    dense: true,
    cellDates: false,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });

  const now = new Date();
  const filePeriod = detectPeriodFromText(file.name);
  const bulan = filePeriod.bulan || now.getMonth() + 1;
  const tahun = filePeriod.tahun || now.getFullYear();
  const defaultDate = `${tahun}-${String(bulan).padStart(2, '0')}-01`;

  const result: ParsedSmsiWorkbook = {
    fileName: file.name,
    bulan,
    tahun,
    matchedSheets: [],
    allSheets: workbook.SheetNames,
    rekeningBalances: PT_SMSI_CANONICAL_REKENING.map((s) => ({
      key: s.key,
      nama_bank: s.nama_bank,
      nomor_rekening: s.nomor_rekening,
      jenis: s.jenis,
      saldo_awal: 0,
      saldo_berjalan: 0,
    })),
    arusKasRows: [],
    pengeluaranRows: [],
    piutangRows: [],
    materialRows: [],
    servisArmadaRows: [],
    karyawanGajiRows: [],
    warnings: [],
  };

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      raw: true,
    });
    if (!rows || rows.length === 0) continue;

    const normName = sheetName.toUpperCase().replace(/\s+/g, ' ').trim();
    const headerPeek = rows
      .slice(0, 14)
      .flat()
      .map((c) => cleanStr(c).toLowerCase())
      .join(' ');

    if (
      normName.includes('UPDATA MATERIAL') ||
      normName.includes('UPDATE MATERIAL') ||
      normName.includes('MATERIAL PT') ||
      normName.includes('MATERIAL JARINGAN') ||
      normName === 'MATERIAL' ||
      (/nama material|stok minimum|eye bolt/.test(headerPeek) && !normName.includes('ARMADA'))
    ) {
      result.matchedSheets.push(sheetName);
      parseMaterialSheet(rows, result);
      continue;
    }

    if (
      normName.includes('GAJI') ||
      normName.includes('UANG MAKAN') ||
      normName.includes('PAYROLL') ||
      /gaji pokok|uang makan|total bersih/.test(headerPeek)
    ) {
      result.matchedSheets.push(sheetName);
      parseGajiMakanSheet(rows, result);
      continue;
    }

    if (
      normName.includes('ARMADA') ||
      normName.includes('ALAT KERJA') ||
      normName.includes('NOTA MATERIAL') ||
      /bengkel|servis|h5t|k5t|granmax|innova/.test(headerPeek)
    ) {
      result.matchedSheets.push(sheetName);
      parseMultiBlockFinancialSheet(rows, defaultDate, 'ARMADA', result);
      continue;
    }

    if (
      normName.includes('ARUS KEUANGAN') ||
      normName.includes('KEUANGAN PUSAT') ||
      normName.includes('ARUS KAS') ||
      /195964664|2381166211|2381517952|cash on hand|saldo awal|jaringan|instalasi|piutang/.test(
        headerPeek
      )
    ) {
      result.matchedSheets.push(sheetName);
      parseMultiBlockFinancialSheet(rows, defaultDate, 'PENGELUARAN', result);
      continue;
    }
  }

  // Fallback untuk CSV / sheet tunggal bernama Sheet1
  if (result.matchedSheets.length === 0 && workbook.SheetNames.length > 0) {
    const firstSheet = workbook.SheetNames[0];
    const ws = workbook.Sheets[firstSheet];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      raw: true,
    });
    if (rows.length > 0) {
      result.matchedSheets.push(firstSheet);
      parseMaterialSheet(rows, result);
      if (result.materialRows.length === 0) {
        parseGajiMakanSheet(rows, result);
      }
      if (result.materialRows.length === 0 && result.karyawanGajiRows.length === 0) {
        parseMultiBlockFinancialSheet(rows, defaultDate, 'PENGELUARAN', result);
      }
    }
  }

  const totalParsed =
    result.rekeningBalances.filter((r) => r.saldo_berjalan > 0).length +
    result.arusKasRows.length +
    result.pengeluaranRows.length +
    result.piutangRows.length +
    result.materialRows.length +
    result.servisArmadaRows.length +
    result.karyawanGajiRows.length;

  if (totalParsed === 0) {
    result.warnings.push(
      'Tidak ada baris data keuangan/material/SDM yang dikenali. Pastikan struktur kolom sheet sesuai format PT SMSI.'
    );
  }

  return result;
}
