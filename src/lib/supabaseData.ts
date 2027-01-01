import {
  ALL_ROLES,
  DAILY_FIELD_ROLE_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
  OPERATIONAL_MODULES,
  OPERATIONAL_ROLES,
  ROLE_LABELS,
  canManageArmadaRole,
  isFieldWorkerRole,
  isFullAccessRole,
  normalizeDailyFieldRole,
  normalizeRole,
  type AbsensiRecord,
  type AnggotaTimMandor,
  type AppDataset,
  type Armada,
  type ArusKas,
  type AuditAction,
  type AuditLog,
  type CraneCondition,
  type DailyFieldRole,
  type FieldWorkerAssignment,
  type FleetCategory,
  type AlatDibawaItem,
  type AlatDibawaKondisi,
  type AlatDibawaLog,
  type AlatDibawaStatus,
  type InventarisFasilitas,
  type Karyawan,
  type KategoriPengeluaran,
  type KinerjaKaryawan,
  type LaporanLaden,
  type LogPemakaianArmada,
  type LogPemakaianStatus,
  type LogProgresPekerjaan,
  type MakanBbm,
  type ManifestKeberangkatan,
  type ManifestStatus,
  type Material,
  type MaterialTransaksi,
  type ModuleId,
  type NotifikasiSistem,
  type OperationalModuleId,
  type Payroll,
  type PengajuanAlat,
  type PengaturanAbsensi,
  type Pengeluaran,
  type PenugasanHarianEntry,
  type PersiapanKeberangkatan,
  type PersiapanKeberangkatanItem,
  type Piutang,
  type Proyek,
  type Rekening,
  type RotasiMandorState,
  type ServisArmada,
  type SubPekerjaan,
  type SumberKlien,
  type UserProfile,
  type UserRole,
} from '../types';
import {
  createInitialAlatDibawa,
  createInitialInventarisFasilitas,
  createInitialLaporanLaden,
  createInitialManifestKeberangkatan,
  createInitialPengajuanAlat,
  createInitialProyekList,
  createInitialRotasiMandor,
} from '../utils/divisionSeeds';
import { calcProjectProgress, DEFAULT_SKEMA_PEMBAYARAN } from '../utils/projectWorkflow';
import {
  PT_SMSI_CANONICAL_REKENING,
  matchCanonicalRekeningKey,
  type CanonicalRekeningKey,
  type ParsedSmsiWorkbook,
} from '../utils/excelImportParser';
import { buildFleetAlerts } from '../utils/fleetMaintenance';
import { formatJamWib } from '../utils/format';
import { calculateHaversineDistanceMeters } from '../utils/geofencing';
import { loadCloudDoc, saveCloudDoc } from './cloudModuleStore';
import { isSupabaseConfigured, supabase } from './supabase';

const VALID_ROLES: UserRole[] = ALL_ROLES;

export const DEMO_EMAIL_HINTS: Record<UserRole, string> = {
  admin_aplikasi: 'superadmin@smsi.co.id',
  direktur_utama: 'dirut@smsi.co.id',
  manager_teknik: 'dirtek@smsi.co.id',
  direktur_keuangan: 'dirkeu@smsi.co.id',
  admin_kantor: 'admin@smsi.co.id',
  kepala_gudang: 'kapgudang@smsi.co.id',
  staf_gudang: 'stafgudang@smsi.co.id',
  staf_teknik: 'kapmandor@smsi.co.id',
  mandor: 'mandor@smsi.co.id',
  laden: 'laden@smsi.co.id',
  karyawan_lapangan: 'karyawan@smsi.co.id',
  driver: 'driver@smsi.co.id',
};

export const PT_SMSI_FIELD_STAFF_NAMES: readonly string[] = [
  'ADITYA',
  'AFIF',
  'ARDIAN',
  'ARIF',
  'BAGIO',
  'BUDI',
  'EDY P',
  'FATKHUL',
  'FERI',
  'GOMBLOH',
  'HASYIM',
  'HERI',
  'IFFAN',
  'INDRA',
  'KAMAL',
  'KHUDZIL',
  'NUR KHOLIS',
  'PAWIT',
  'PURWANTO A',
  'SARIJO',
  'SEPTA',
  'SLAMET',
  'SODIKIN',
  'SUPAR',
  'SUTRISNO',
  'TUMIRIN',
  'WAHYONO',
  'WO SLAMET',
  'RESTU',
  'ADIB',
];

export function buildDefaultDemoProfile(
  role: UserRole,
  peranHariIni?: DailyFieldRole
): UserProfile {
  const email = DEMO_EMAIL_HINTS[role] || `${role}@smsi.co.id`;
  const effectiveDaily: UserProfile['peran_hari_ini'] =
    role === 'admin_kantor'
      ? 'admin_kantor'
      : isFieldWorkerRole(role)
        ? peranHariIni || (role as DailyFieldRole)
        : undefined;
  return {
    id: `demo-${role}`,
    nama_lengkap: ROLE_LABELS[role] || role,
    email,
    role,
    jabatan: ROLE_LABELS[role] || role,
    status_akun: 'Aktif',
    peran_hari_ini: effectiveDaily,
    created_at: new Date().toISOString(),
  };
}

const DEFAULT_PENGATURAN_ABSENSI: PengaturanAbsensi = {
  jam_masuk: '08:00',
  toleransi_terlambat_menit: 15,
  jam_pulang: '17:00',
  nama_lokasi: 'Kantor Pusat PT SMSI',
  latitude: -6.178306,
  longitude: 106.631889,
  radius_meter: 150,
  updated_at: new Date().toISOString(),
};

export function createEmptyAppDataset(
  rolePermissions?: Record<UserRole, ModuleId[]>
): AppDataset {
  return {
    rekening: [],
    arus_kas: [],
    kategori_pengeluaran: [],
    pengeluaran: [],
    karyawan: [],
    makan_bbm: [],
    material: [],
    material_transaksi: [],
    armada: [],
    servis_armada: [],
    payroll: [],
    piutang: [],
    audit_logs: [],
    pengaturan_absensi: structuredClone(DEFAULT_PENGATURAN_ABSENSI),
    absensi: [],
    kinerja_karyawan: [],
    role_permissions: rolePermissions
      ? structuredClone(rolePermissions)
      : structuredClone(DEFAULT_ROLE_PERMISSIONS),
    pending_user_count: 0,
    proyek: [],
    completed_jobs_archive: [],
    pengajuan_alat: [],
    inventaris_fasilitas: [],
    rotasi_mandor: {
      nama_tim: '',
      anggota: [],
      riwayat: [],
      penugasan_harian: {},
      updated_at: new Date().toISOString(),
    },
    laporan_laden: [],
    log_progres_pekerjaan: [],
    manifest_keberangkatan: [],
    persiapan_keberangkatan: [],
    alat_dibawa: [],
    log_pemakaian_armada: [],
    notifikasi: [],
    pekerja_lapangan: [],
  };
}

const tableNameCache: Record<string, string> = {};
const sessionUserCache = new Map<string, UserProfile>();
let activeMemoryUser: UserProfile | null = null;

function extractErrorMessage(err: unknown): string {
  if (!err) return 'Unknown error';
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const rec = err as { message?: unknown; details?: unknown; hint?: unknown; error_description?: unknown; code?: unknown };
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message.trim();
    if (typeof rec.error_description === 'string' && rec.error_description.trim()) return rec.error_description.trim();
    if (typeof rec.details === 'string' && rec.details.trim()) return rec.details.trim();
    if (typeof rec.hint === 'string' && rec.hint.trim()) return rec.hint.trim();
    if (typeof rec.code === 'string' && rec.code.trim()) return `Code ${rec.code.trim()}`;
  }
  return String(err);
}

export function setActiveMemoryUser(u: UserProfile, token?: string): void {
  activeMemoryUser = u;
  sessionUserCache.set(u.id, u);
  if (token) sessionUserCache.set(token, u);
}

export function clearActiveMemoryUser(): void {
  activeMemoryUser = null;
}

function getSb() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase belum dikonfigurasi pada environment aplikasi.');
  }
  return supabase;
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
  );
}

function toNullableUuid(value: unknown): string | null {
  return isUuid(value) ? value.trim() : null;
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function extractMissingColumn(err: { code?: string; message?: string } | null): string | null {
  if (!err?.message) return null;
  const pgrstMatch = err.message.match(/Could not find the ['"]([^'"]+)['"] column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];
  const pgMatch = err.message.match(/column "([^"]+)" of relation "[^"]+" does not exist/i);
  if (pgMatch?.[1]) return pgMatch[1];
  return null;
}

interface SelectOptions {
  columns?: string;
  limit?: number;
}

function settledValue<T>(result: PromiseSettledResult<T>, fallback: T): T {
  return result.status === 'fulfilled' ? result.value : fallback;
}

async function resolveTable(candidates: string[]): Promise<string> {
  const cacheKey = candidates.join('|');
  if (tableNameCache[cacheKey]) return tableNameCache[cacheKey];

  try {
    const sb = getSb();
    for (const name of candidates) {
      const { error } = await sb.from(name).select('*', { head: true, count: 'exact' }).limit(1);
      if (!error || !isMissingTableError(error)) {
        tableNameCache[cacheKey] = name;
        return name;
      }
    }
  } catch (err) {
    console.warn(`[PT SMSI] Gagal memeriksa tabel (${cacheKey}):`, (err as Error)?.message || err);
  }
  tableNameCache[cacheKey] = candidates[0];
  return candidates[0];
}

async function safeSelectAll(
  candidates: string[],
  orderBy?: { column: string; ascending: boolean },
  opts?: SelectOptions
): Promise<Record<string, unknown>[]> {
  const tableFallback = candidates[0] || 'unknown';
  try {
    const sb = getSb();
    const table = await resolveTable(candidates);
    const cols = opts?.columns || '*';
    let query = sb.from(table).select(cols);
    if (orderBy) {
      query = query.order(orderBy.column, { ascending: orderBy.ascending });
    }
    if (opts?.limit && opts.limit > 0) {
      query = query.limit(opts.limit);
    }
    let { data, error } = await query;
    if (error && (orderBy || cols !== '*')) {
      let retryQuery = sb.from(table).select('*');
      if (opts?.limit && opts.limit > 0) {
        retryQuery = retryQuery.limit(opts.limit);
      }
      const retry = await retryQuery;
      data = retry.data;
      error = retry.error;
    }
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn(`[PT SMSI] Gagal memuat tabel ${table}: ${extractErrorMessage(error)}`);
      }
      return [];
    }
    const safeData = Array.isArray(data) ? data : [];
    return safeData as unknown as Record<string, unknown>[];
  } catch (err) {
    console.warn(`[PT SMSI] Gagal memuat tabel ${tableFallback}: ${extractErrorMessage(err)}`);
    return [];
  }
}

async function safeSelectOptionalTable(
  tableName: string,
  opts?: SelectOptions
): Promise<Record<string, unknown>[]> {
  try {
    const sb = getSb();
    const cols = opts?.columns || '*';
    let query = sb.from(tableName).select(cols);
    if (opts?.limit && opts.limit > 0) {
      query = query.limit(opts.limit);
    }
    let { data, error } = await query;
    if (error && cols !== '*') {
      let retryQuery = sb.from(tableName).select('*');
      if (opts?.limit && opts.limit > 0) {
        retryQuery = retryQuery.limit(opts.limit);
      }
      const retry = await retryQuery;
      data = retry.data;
      error = retry.error;
    }
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn(`[PT SMSI] Gagal memuat tabel opsional ${tableName}: ${extractErrorMessage(error)}`);
      }
      return [];
    }
    const safeData = Array.isArray(data) ? data : [];
    return safeData as unknown as Record<string, unknown>[];
  } catch (err) {
    console.warn(`[PT SMSI] Gagal memuat tabel opsional ${tableName}: ${extractErrorMessage(err)}`);
    return [];
  }
}

async function safeSelectMergedTables(
  candidates: string[],
  orderBy?: { column: string; ascending: boolean },
  opts?: SelectOptions
): Promise<Record<string, unknown>[]> {
  let sb: ReturnType<typeof getSb>;
  try {
    sb = getSb();
  } catch (err) {
    console.warn(`[PT SMSI] Supabase belum siap untuk (${candidates.join(', ')}): ${extractErrorMessage(err)}`);
    return [];
  }
  const cols = opts?.columns || '*';
  const settledBatches = await Promise.allSettled(
    candidates.map(async (tableName) => {
      try {
        let query = sb.from(tableName).select(cols);
        if (orderBy) {
          query = query.order(orderBy.column, { ascending: orderBy.ascending });
        }
        if (opts?.limit && opts.limit > 0) {
          query = query.limit(opts.limit);
        }
        let { data, error } = await query;
        if (error && (orderBy || cols !== '*')) {
          let retryQuery = sb.from(tableName).select('*');
          if (opts?.limit && opts.limit > 0) {
            retryQuery = retryQuery.limit(opts.limit);
          }
          const retry = await retryQuery;
          data = retry.data;
          error = retry.error;
        }
        if (error) {
          if (!isMissingTableError(error)) {
            console.warn(`[PT SMSI] Gagal memuat tabel ${tableName}: ${extractErrorMessage(error)}`);
          }
          return [] as Record<string, unknown>[];
        }
        const safeData = Array.isArray(data) ? data : [];
        return safeData as unknown as Record<string, unknown>[];
      } catch (err) {
        console.warn(`[PT SMSI] Gagal memuat tabel ${tableName}: ${extractErrorMessage(err)}`);
        return [] as Record<string, unknown>[];
      }
    })
  );

  const byId = new Map<string, Record<string, unknown>>();
  const extras: Record<string, unknown>[] = [];
  for (const res of settledBatches) {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue;
    for (const row of res.value) {
      if (!row || typeof row !== 'object') continue;
      const id = row.id !== undefined && row.id !== null ? String(row.id) : '';
      if (!id) {
        extras.push(row);
        continue;
      }
      if (!byId.has(id)) {
        byId.set(id, row);
      }
    }
  }
  return [...Array.from(byId.values()), ...extras];
}

function toDeterministicUuid(seed: string): string {
  const raw = String(seed ?? '');
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.trim())) {
    return raw.trim();
  }
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const a = part(h1);
  const b = part(h2);
  const c = part(h1 ^ h2);
  const d = part((h1 >>> 1) + h2);
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-8${c.slice(1, 4)}-${c.slice(4, 8)}${d}`;
}

function parseSubPekerjaanList(
  raw: unknown,
  fallbackNow: string,
  proyekId: string
): SubPekerjaan[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((s, idx) => ({
      id: String(s.id || `sub-${idx + 1}`),
      proyek_id: String(s.proyek_id || proyekId),
      nama_sub: String(s.nama_sub || s.nama || `Sub-Pekerjaan ${idx + 1}`),
      bobot_persen: Math.max(0, Math.min(100, Number(s.bobot_persen ?? s.bobot ?? 0) || 0)),
      anggaran_alokasi: Number(s.anggaran_alokasi ?? s.anggaran ?? 0) || 0,
      dana_terpakai: Number(s.dana_terpakai ?? s.realisasi ?? 0) || 0,
      progres_persen: Math.max(0, Math.min(100, Number(s.progres_persen ?? s.progres ?? 0) || 0)),
      penanggung_jawab: String(s.penanggung_jawab || s.pic || s.mandor_nama || 'Mandor Lapangan'),
      mandor_nama: s.mandor_nama ? String(s.mandor_nama) : undefined,
      karyawan_list: Array.isArray(s.karyawan_list) ? s.karyawan_list.map(String) : undefined,
      catatan_terakhir: s.catatan_terakhir ? String(s.catatan_terakhir) : undefined,
      updated_at: String(s.updated_at || fallbackNow),
      updated_by: s.updated_by ? String(s.updated_by) : undefined,
    }));
}

function mapProyekTableRow(
  row: Record<string, unknown>,
  childSubs: SubPekerjaan[]
): Proyek {
  const nowIso = new Date().toISOString();
  const createdAt = String(row.created_at || nowIso);
  const updatedAt = String(row.updated_at || createdAt);
  const rowId = String(row.id || newUuid());

  const jsonSubs = parseSubPekerjaanList(row.sub_pekerjaan, updatedAt, rowId);
  const daftarSubs = parseSubPekerjaanList(row.daftar_pekerjaan, updatedAt, rowId);
  const resolvedSubs =
    jsonSubs.length > 0
      ? jsonSubs
      : daftarSubs.length > 0
        ? daftarSubs
        : childSubs.length > 0
          ? childSubs
          : [];

  const karyawanRaw = row.karyawan_ditugaskan;
  let karyawanList: string[] | undefined;
  if (Array.isArray(karyawanRaw)) {
    karyawanList = karyawanRaw.map(String);
  } else if (typeof karyawanRaw === 'string' && karyawanRaw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(karyawanRaw);
      if (Array.isArray(parsed)) karyawanList = parsed.map(String);
    } catch {
      karyawanList = undefined;
    }
  }

  const mapped: Proyek = {
    id: rowId,
    kode_proyek: String(row.kode_proyek || row.kode || `PRJ-${rowId.slice(0, 6).toUpperCase()}`),
    nama_proyek: String(row.nama_proyek || row.nama || 'Proyek PT SMSI'),
    klien: String(row.klien || row.nama_klien || 'PT PLN (Persero)'),
    sumber_klien: (row.sumber_klien as SumberKlien | undefined) || undefined,
    pemberi_kerja: row.pemberi_kerja ? String(row.pemberi_kerja) : undefined,
    sub_kategori: row.sub_kategori ? String(row.sub_kategori) : undefined,
    nama_pelanggan: row.nama_pelanggan ? String(row.nama_pelanggan) : undefined,
    jenis_pekerjaan: row.jenis_pekerjaan ? String(row.jenis_pekerjaan) : undefined,
    file_spk: row.file_spk ? String(row.file_spk) : undefined,
    file_spk_nama: row.file_spk_nama ? String(row.file_spk_nama) : undefined,
    file_gambar_pekerjaan: row.file_gambar_pekerjaan ? String(row.file_gambar_pekerjaan) : undefined,
    file_gambar_pekerjaan_nama: row.file_gambar_pekerjaan_nama
      ? String(row.file_gambar_pekerjaan_nama)
      : undefined,
    file_reservasi: (row.file_reservasi || row.file_reservasi_url)
      ? String(row.file_reservasi || row.file_reservasi_url)
      : undefined,
    file_reservasi_url: (row.file_reservasi_url || row.file_reservasi)
      ? String(row.file_reservasi_url || row.file_reservasi)
      : undefined,
    file_reservasi_nama: row.file_reservasi_nama ? String(row.file_reservasi_nama) : undefined,
    file_surat_jalan: (row.file_surat_jalan || row.file_surat_jalan_url)
      ? String(row.file_surat_jalan || row.file_surat_jalan_url)
      : undefined,
    file_surat_jalan_url: (row.file_surat_jalan_url || row.file_surat_jalan)
      ? String(row.file_surat_jalan_url || row.file_surat_jalan)
      : undefined,
    file_surat_jalan_nama: row.file_surat_jalan_nama ? String(row.file_surat_jalan_nama) : undefined,
    file_daftar_material_url: row.file_daftar_material_url
      ? String(row.file_daftar_material_url)
      : undefined,
    file_daftar_material_nama: row.file_daftar_material_nama
      ? String(row.file_daftar_material_nama)
      : undefined,
    material_pln: Array.isArray(row.material_pln) ? (row.material_pln as Proyek['material_pln']) : undefined,
    skema_pembayaran: row.skema_pembayaran ? String(row.skema_pembayaran) : DEFAULT_SKEMA_PEMBAYARAN,
    lokasi: String(row.lokasi || row.alamat || '-'),
    nilai_kontrak: Number(row.nilai_kontrak ?? row.anggaran ?? row.nilai ?? 0) || 0,
    estimasi_biaya_operasional:
      row.estimasi_biaya_operasional !== undefined && row.estimasi_biaya_operasional !== null
        ? Number(row.estimasi_biaya_operasional) || 0
        : row.estimasi_biaya !== undefined && row.estimasi_biaya !== null
          ? Number(row.estimasi_biaya) || 0
          : undefined,
    dana_terpakai: Number(row.dana_terpakai ?? row.realisasi ?? 0) || 0,
    progres_total_persen:
      row.progres_total_persen !== undefined && row.progres_total_persen !== null
        ? Number(row.progres_total_persen) || 0
        : row.progres_persen !== undefined && row.progres_persen !== null
          ? Number(row.progres_persen) || 0
          : row.progres !== undefined && row.progres !== null
            ? Number(row.progres) || 0
            : undefined,
    progres_persen:
      row.progres_persen !== undefined && row.progres_persen !== null
        ? Number(row.progres_persen) || 0
        : row.progres_total_persen !== undefined && row.progres_total_persen !== null
          ? Number(row.progres_total_persen) || 0
          : row.progres !== undefined && row.progres !== null
            ? Number(row.progres) || 0
            : undefined,
    catatan_progres_terakhir: row.catatan_progres_terakhir
      ? String(row.catatan_progres_terakhir)
      : undefined,
    mandor_pelapor: row.mandor_pelapor ? String(row.mandor_pelapor) : undefined,
    dikonfirmasi_selesai_at: row.dikonfirmasi_selesai_at
      ? String(row.dikonfirmasi_selesai_at)
      : undefined,
    dikonfirmasi_selesai_by: row.dikonfirmasi_selesai_by
      ? String(row.dikonfirmasi_selesai_by)
      : undefined,
    tanggal_mulai: String(row.tanggal_mulai || createdAt.slice(0, 10)),
    target_selesai: String(row.target_selesai || createdAt.slice(0, 10)),
    status: (row.status ? String(row.status) : 'Menunggu Dirkeu') as Proyek['status'],
    sub_pekerjaan: resolvedSubs,
    catatan_dirtek: row.catatan_dirtek ? String(row.catatan_dirtek) : undefined,
    approved_dirkeu_by: row.approved_dirkeu_by ? String(row.approved_dirkeu_by) : undefined,
    approved_dirkeu_at: row.approved_dirkeu_at ? String(row.approved_dirkeu_at) : undefined,
    catatan_dirkeu: row.catatan_dirkeu ? String(row.catatan_dirkeu) : undefined,
    approved_dirut_by: row.approved_dirut_by ? String(row.approved_dirut_by) : undefined,
    approved_dirut_at: row.approved_dirut_at ? String(row.approved_dirut_at) : undefined,
    catatan_dirut: row.catatan_dirut ? String(row.catatan_dirut) : undefined,
    mandor_ditugaskan: row.mandor_ditugaskan ? String(row.mandor_ditugaskan) : undefined,
    karyawan_ditugaskan: karyawanList,
    distributed_by: row.distributed_by ? String(row.distributed_by) : undefined,
    distributed_at: row.distributed_at ? String(row.distributed_at) : undefined,
    dana_estimasi_dicairkan: Boolean(row.dana_estimasi_dicairkan),
    dana_estimasi_at: row.dana_estimasi_at ? String(row.dana_estimasi_at) : undefined,
    dana_estimasi_ref_id: row.dana_estimasi_ref_id ? String(row.dana_estimasi_ref_id) : undefined,
    dana_kontrak_masuk: Boolean(row.dana_kontrak_masuk),
    dana_kontrak_at: row.dana_kontrak_at ? String(row.dana_kontrak_at) : undefined,
    dana_kontrak_ref_id: row.dana_kontrak_ref_id ? String(row.dana_kontrak_ref_id) : undefined,
    created_by: row.created_by ? String(row.created_by) : undefined,
    created_at: createdAt,
    updated_at: updatedAt,
  };
  if (mapped.progres_total_persen === undefined) {
    mapped.progres_total_persen = calcProjectProgress(mapped);
  }
  if (mapped.progres_persen === undefined) {
    mapped.progres_persen = mapped.progres_total_persen;
  }
  return mapped;
}

function extractInvalidUuidColumn(err: { code?: string; message?: string } | null): string | null {
  if (!err || err.code !== '22P02') return null;
  const msg = err.message || '';
  const match = msg.match(/column "([^"]+)"/i);
  return match?.[1] || null;
}

async function syncProyekToSupabaseTable(proyek: Proyek, throwOnError = true): Promise<Proyek> {
  const sb = getSb();
  const canonicalId = isUuid(proyek.id) ? proyek.id : toDeterministicUuid(proyek.id);
  const subs = (Array.isArray(proyek.sub_pekerjaan) ? proyek.sub_pekerjaan : []).map((s) => ({
    ...s,
    proyek_id: canonicalId,
  }));
  const progresPct = proyek.progres_total_persen ?? calcProjectProgress({ ...proyek, sub_pekerjaan: subs });

  const payload: Record<string, unknown> = {
    id: canonicalId,
    kode_proyek: proyek.kode_proyek,
    nama_proyek: proyek.nama_proyek,
    nama: proyek.nama_proyek,
    klien: proyek.klien || 'PT PLN (Persero)',
    sumber_klien: proyek.sumber_klien || 'PLN',
    pemberi_kerja: proyek.pemberi_kerja || null,
    sub_kategori: proyek.sub_kategori || null,
    nama_pelanggan: proyek.nama_pelanggan || null,
    jenis_pekerjaan: proyek.jenis_pekerjaan || null,
    file_spk: proyek.file_spk || null,
    file_spk_nama: proyek.file_spk_nama || null,
    file_gambar_pekerjaan: proyek.file_gambar_pekerjaan || null,
    file_gambar_pekerjaan_nama: proyek.file_gambar_pekerjaan_nama || null,
    file_reservasi: proyek.file_reservasi || proyek.file_reservasi_url || null,
    file_reservasi_url: proyek.file_reservasi_url || proyek.file_reservasi || null,
    file_reservasi_nama: proyek.file_reservasi_nama || null,
    file_surat_jalan: proyek.file_surat_jalan || proyek.file_surat_jalan_url || null,
    file_surat_jalan_url: proyek.file_surat_jalan_url || proyek.file_surat_jalan || null,
    file_surat_jalan_nama: proyek.file_surat_jalan_nama || null,
    file_daftar_material_url: proyek.file_daftar_material_url || null,
    file_daftar_material_nama: proyek.file_daftar_material_nama || null,
    material_pln: Array.isArray(proyek.material_pln) ? proyek.material_pln : [],
    skema_pembayaran: proyek.skema_pembayaran || DEFAULT_SKEMA_PEMBAYARAN,
    lokasi: proyek.lokasi || 'Area Operasional PT SMSI',
    nilai_kontrak: proyek.nilai_kontrak,
    anggaran: proyek.nilai_kontrak,
    estimasi_biaya_operasional: proyek.estimasi_biaya_operasional ?? 0,
    estimasi_biaya: proyek.estimasi_biaya_operasional ?? 0,
    dana_terpakai: proyek.dana_terpakai ?? 0,
    realisasi: proyek.dana_terpakai ?? 0,
    progres_total_persen: progresPct,
    progres_persen: proyek.progres_persen ?? progresPct,
    progres: progresPct,
    catatan_progres_terakhir: proyek.catatan_progres_terakhir || null,
    mandor_pelapor: proyek.mandor_pelapor || null,
    dikonfirmasi_selesai_at: proyek.dikonfirmasi_selesai_at || null,
    dikonfirmasi_selesai_by: proyek.dikonfirmasi_selesai_by || null,
    tanggal_mulai: proyek.tanggal_mulai,
    target_selesai: proyek.target_selesai,
    status: proyek.status,
    sub_pekerjaan: subs,
    daftar_pekerjaan: subs,
    catatan_dirtek: proyek.catatan_dirtek || null,
    approved_dirkeu_by: proyek.approved_dirkeu_by || null,
    approved_dirkeu_at: proyek.approved_dirkeu_at || null,
    catatan_dirkeu: proyek.catatan_dirkeu || null,
    approved_dirut_by: proyek.approved_dirut_by || null,
    approved_dirut_at: proyek.approved_dirut_at || null,
    catatan_dirut: proyek.catatan_dirut || null,
    mandor_ditugaskan: proyek.mandor_ditugaskan || null,
    karyawan_ditugaskan: proyek.karyawan_ditugaskan || [],
    distributed_by: proyek.distributed_by || null,
    distributed_at: proyek.distributed_at || null,
    dana_estimasi_dicairkan: Boolean(proyek.dana_estimasi_dicairkan),
    dana_estimasi_at: proyek.dana_estimasi_at || null,
    dana_estimasi_ref_id: proyek.dana_estimasi_ref_id || null,
    dana_kontrak_masuk: Boolean(proyek.dana_kontrak_masuk),
    dana_kontrak_at: proyek.dana_kontrak_at || null,
    dana_kontrak_ref_id: proyek.dana_kontrak_ref_id || null,
    created_by: proyek.created_by || null,
    created_at: proyek.created_at,
    updated_at: proyek.updated_at,
  };

  let lastErrorMsg = 'Gagal menyimpan proyek ke tabel Supabase public.proyek.';
  const nonUuidFallbackCols = [
    'created_by',
    'approved_dirkeu_by',
    'approved_dirut_by',
    'distributed_by',
    'dana_estimasi_ref_id',
    'dana_kontrak_ref_id',
  ];

  const maxAttempts = Math.max(24, Object.keys(payload).length + 6);
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data, error } = await sb
      .from('proyek')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (!error && data) {
      return {
        ...proyek,
        id: String((data as Record<string, unknown>).id || canonicalId),
        sub_pekerjaan: subs,
      };
    }

    lastErrorMsg = error?.message || lastErrorMsg;
    const missingCol = extractMissingColumn(error);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }

    if (error?.code === '22P02') {
      const badCol = extractInvalidUuidColumn(error);
      if (badCol && badCol in payload && badCol !== 'id') {
        delete payload[badCol];
        continue;
      }
      const offendingNonUuid = nonUuidFallbackCols.find(
        (c) => c in payload && typeof payload[c] === 'string' && !isUuid(payload[c])
      );
      if (offendingNonUuid) {
        delete payload[offendingNonUuid];
        continue;
      }
    }

    if (error?.code === '23505' && payload.kode_proyek) {
      const { data: existingByKode } = await sb
        .from('proyek')
        .select('id')
        .eq('kode_proyek', String(payload.kode_proyek))
        .maybeSingle();
      if (existingByKode?.id && String(existingByKode.id) !== String(payload.id)) {
        payload.id = String(existingByKode.id);
        continue;
      }
    }

    break;
  }

  if (throwOnError) {
    throw new Error(`Gagal menyimpan ke tabel public.proyek Supabase: ${lastErrorMsg}`);
  }
  return { ...proyek, id: canonicalId, sub_pekerjaan: subs };
}

async function loadAllProyekUnified(): Promise<Proyek[]> {
  const sb = getSb();
  const { data: rawProyekData, error: proyekErr } = await sb
    .from('proyek')
    .select('*')
    .order('created_at', { ascending: false });

  if (proyekErr && !isMissingTableError(proyekErr)) {
    throw new Error(`Gagal membaca tabel public.proyek Supabase: ${proyekErr.message}`);
  }

  const rawProyekRows = (rawProyekData || []) as Record<string, unknown>[];
  const [rawSubA, rawSubB, docList] = await Promise.all([
    safeSelectOptionalTable('sub_pekerjaan'),
    safeSelectOptionalTable('proyek_sub_pekerjaan'),
    loadCloudDoc<Proyek[]>('proyek', createInitialProyekList),
  ]);

  const subsByProyekId = new Map<string, SubPekerjaan[]>();
  for (const s of [...rawSubA, ...rawSubB]) {
    const pid = String(s.proyek_id || '');
    if (!pid) continue;
    const arr = subsByProyekId.get(pid) || [];
    arr.push(
      ...parseSubPekerjaanList(
        [s],
        String(s.updated_at || s.created_at || new Date().toISOString()),
        pid
      )
    );
    subsByProyekId.set(pid, arr);
  }

  const byId = new Map<string, Proyek>();
  const byKode = new Map<string, string>();
  const tableIds = new Set<string>();

  for (const row of rawProyekRows) {
    const pid = String(row.id || '');
    const mapped = mapProyekTableRow(row, subsByProyekId.get(pid) || []);
    byId.set(mapped.id, mapped);
    tableIds.add(mapped.id);
    if (mapped.kode_proyek) byKode.set(mapped.kode_proyek.toUpperCase(), mapped.id);
  }

  const legacyToMigrate: Proyek[] = [];
  for (const docItem of Array.isArray(docList) ? docList : []) {
    const normalizedDoc: Proyek = {
      ...docItem,
      sub_pekerjaan: Array.isArray(docItem.sub_pekerjaan)
        ? docItem.sub_pekerjaan
        : parseSubPekerjaanList(
            (docItem as unknown as Record<string, unknown>).daftar_pekerjaan,
            docItem.updated_at || new Date().toISOString(),
            docItem.id
          ),
    };
    const matchKey =
      byId.has(normalizedDoc.id)
        ? normalizedDoc.id
        : normalizedDoc.kode_proyek
          ? byKode.get(normalizedDoc.kode_proyek.toUpperCase())
          : undefined;

    if (!matchKey) {
      const migratedUuid = isUuid(normalizedDoc.id)
        ? normalizedDoc.id
        : toDeterministicUuid(normalizedDoc.id);
      const migratedItem: Proyek = {
        ...normalizedDoc,
        id: migratedUuid,
        sub_pekerjaan: normalizedDoc.sub_pekerjaan.map((s) => ({ ...s, proyek_id: migratedUuid })),
      };
      byId.set(migratedUuid, migratedItem);
      if (migratedItem.kode_proyek) {
        byKode.set(migratedItem.kode_proyek.toUpperCase(), migratedUuid);
      }
      legacyToMigrate.push(migratedItem);
      continue;
    }

    const existing = byId.get(matchKey)!;
    const docTs = Date.parse(normalizedDoc.updated_at || normalizedDoc.created_at || '') || 0;
    const tblTs = Date.parse(existing.updated_at || existing.created_at || '') || 0;
    const mergedSubs =
      normalizedDoc.sub_pekerjaan.length >= existing.sub_pekerjaan.length
        ? normalizedDoc.sub_pekerjaan
        : existing.sub_pekerjaan;

    const baseMerged =
      docTs >= tblTs
        ? { ...existing, ...normalizedDoc, id: existing.id, sub_pekerjaan: mergedSubs }
        : { ...normalizedDoc, ...existing, id: existing.id, sub_pekerjaan: mergedSubs };

    byId.set(matchKey, {
      ...baseMerged,
      pemberi_kerja: baseMerged.pemberi_kerja || normalizedDoc.pemberi_kerja || existing.pemberi_kerja,
      sub_kategori: baseMerged.sub_kategori || normalizedDoc.sub_kategori || existing.sub_kategori,
      nama_pelanggan: baseMerged.nama_pelanggan || normalizedDoc.nama_pelanggan || existing.nama_pelanggan,
      jenis_pekerjaan: baseMerged.jenis_pekerjaan || normalizedDoc.jenis_pekerjaan || existing.jenis_pekerjaan,
      file_spk: baseMerged.file_spk || normalizedDoc.file_spk || existing.file_spk,
      file_spk_nama: baseMerged.file_spk_nama || normalizedDoc.file_spk_nama || existing.file_spk_nama,
      file_gambar_pekerjaan:
        baseMerged.file_gambar_pekerjaan ||
        normalizedDoc.file_gambar_pekerjaan ||
        existing.file_gambar_pekerjaan,
      file_gambar_pekerjaan_nama:
        baseMerged.file_gambar_pekerjaan_nama ||
        normalizedDoc.file_gambar_pekerjaan_nama ||
        existing.file_gambar_pekerjaan_nama,
      file_reservasi:
        baseMerged.file_reservasi ||
        baseMerged.file_reservasi_url ||
        normalizedDoc.file_reservasi ||
        normalizedDoc.file_reservasi_url ||
        existing.file_reservasi ||
        existing.file_reservasi_url,
      file_reservasi_url:
        baseMerged.file_reservasi_url ||
        baseMerged.file_reservasi ||
        normalizedDoc.file_reservasi_url ||
        normalizedDoc.file_reservasi ||
        existing.file_reservasi_url ||
        existing.file_reservasi,
      file_reservasi_nama:
        baseMerged.file_reservasi_nama || normalizedDoc.file_reservasi_nama || existing.file_reservasi_nama,
      file_surat_jalan:
        baseMerged.file_surat_jalan ||
        baseMerged.file_surat_jalan_url ||
        normalizedDoc.file_surat_jalan ||
        normalizedDoc.file_surat_jalan_url ||
        existing.file_surat_jalan ||
        existing.file_surat_jalan_url,
      file_surat_jalan_url:
        baseMerged.file_surat_jalan_url ||
        baseMerged.file_surat_jalan ||
        normalizedDoc.file_surat_jalan_url ||
        normalizedDoc.file_surat_jalan ||
        existing.file_surat_jalan_url ||
        existing.file_surat_jalan,
      file_surat_jalan_nama:
        baseMerged.file_surat_jalan_nama ||
        normalizedDoc.file_surat_jalan_nama ||
        existing.file_surat_jalan_nama,
      file_daftar_material_url:
        baseMerged.file_daftar_material_url ||
        normalizedDoc.file_daftar_material_url ||
        existing.file_daftar_material_url,
      file_daftar_material_nama:
        baseMerged.file_daftar_material_nama ||
        normalizedDoc.file_daftar_material_nama ||
        existing.file_daftar_material_nama,
      material_pln:
        Array.isArray(baseMerged.material_pln) && baseMerged.material_pln.length > 0
          ? baseMerged.material_pln
          : Array.isArray(normalizedDoc.material_pln) && normalizedDoc.material_pln.length > 0
            ? normalizedDoc.material_pln
            : existing.material_pln,
    });
  }

  // Migrasikan proyek lama yang belum tercatat di public.proyek secara otomatis
  if (legacyToMigrate.length > 0) {
    await Promise.all(
      legacyToMigrate.map((item) => syncProyekToSupabaseTable(item, false).catch(() => item))
    );
  }

  return Array.from(byId.values()).sort((a, b) => {
    const tb = Date.parse(b.updated_at || b.created_at || '') || 0;
    const ta = Date.parse(a.updated_at || a.created_at || '') || 0;
    return tb - ta;
  });
}

async function saveProyekListSynced(list: Proyek[], touched?: Proyek): Promise<Proyek | undefined> {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ptsmsi-local-proyek-write'));
  }
  let savedTouched = touched;
  if (touched) {
    savedTouched = await syncProyekToSupabaseTable(touched, true);
  }
  const normalizedList = savedTouched
    ? list.map((p) => (p.id === touched?.id || p.id === savedTouched!.id ? savedTouched! : p))
    : list;
  await saveCloudDoc('proyek', normalizedList).catch(() => {
    // Tabel public.proyek sudah menjadi penyimpanan utama yang terverifikasi
  });
  return savedTouched;
}

async function archiveCompletedProyek(proyek: Proyek): Promise<void> {
  const now = new Date().toISOString();
  const snapshot: Proyek = {
    ...proyek,
    status: 'Selesai',
    progres_persen: 100,
    progres_total_persen: 100,
    dikonfirmasi_selesai_at: proyek.dikonfirmasi_selesai_at || proyek.updated_at || now,
    dikonfirmasi_selesai_by:
      proyek.dikonfirmasi_selesai_by ||
      proyek.mandor_pelapor ||
      proyek.mandor_ditugaskan ||
      'Mandor Lapangan',
    // Ringankan payload arsip dengan menghapus dataUrl base64 besar
    file_spk: undefined,
    file_gambar_pekerjaan: undefined,
    file_reservasi: undefined,
    file_reservasi_url: undefined,
    file_surat_jalan: undefined,
    file_surat_jalan_url: undefined,
    file_daftar_material_url: undefined,
  };
  const archive = await loadCloudDoc<Proyek[]>('completed_jobs_archive', () => []);
  const next = [snapshot, ...archive.filter((a) => a.id !== snapshot.id)].slice(0, 300);
  await saveCloudDoc('completed_jobs_archive', next).catch(() => {
    // Abaikan jika penyimpanan CloudDoc gagal sementara
  });
}

async function safeInsertRow(
  candidates: string[],
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const sb = getSb();
  const table = await resolveTable(candidates);
  const cleanPayload: Record<string, unknown> = { ...payload };
  const maxAttempts = Math.max(14, Object.keys(cleanPayload).length + 2);

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data, error } = await sb.from(table).insert(cleanPayload).select('*').single();
    if (!error && data) {
      return data as Record<string, unknown>;
    }
    const missingCol = extractMissingColumn(error);
    if (missingCol && missingCol in cleanPayload) {
      delete cleanPayload[missingCol];
      continue;
    }
    throw new Error(error?.message || `Gagal menyimpan ke ${table}`);
  }
  throw new Error(`Gagal menyimpan ke ${table} setelah penyesuaian kolom.`);
}

async function safeUpsertRow(
  candidates: string[],
  payload: Record<string, unknown>,
  onConflict = 'id'
): Promise<Record<string, unknown>> {
  const sb = getSb();
  const table = await resolveTable(candidates);
  const cleanPayload: Record<string, unknown> = { ...payload };
  const maxAttempts = Math.max(14, Object.keys(cleanPayload).length + 2);

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data, error } = await sb
      .from(table)
      .upsert(cleanPayload, { onConflict })
      .select('*')
      .single();
    if (!error && data) {
      return data as Record<string, unknown>;
    }
    const missingCol = extractMissingColumn(error);
    if (missingCol && missingCol in cleanPayload) {
      delete cleanPayload[missingCol];
      continue;
    }
    throw new Error(error?.message || `Gagal memperbarui ${table}`);
  }
  throw new Error(`Gagal memperbarui ${table}`);
}

async function safeBulkUpsertRows(
  candidates: string[],
  rows: Record<string, unknown>[],
  onConflict = 'id'
): Promise<number> {
  if (!rows || rows.length === 0) return 0;
  const sb = getSb();
  const table = await resolveTable(candidates);

  // Deduplikasi berdasarkan key onConflict agar PostgreSQL upsert massal tidak bentrok
  const dedupedMap = new Map<string, Record<string, unknown>>();
  const passthrough: Record<string, unknown>[] = [];
  for (const r of rows) {
    const k = r[onConflict];
    if (k !== undefined && k !== null && k !== '') {
      dedupedMap.set(String(k), { ...r });
    } else {
      passthrough.push({ ...r });
    }
  }
  const cleanRows = [...Array.from(dedupedMap.values()), ...passthrough];
  if (cleanRows.length === 0) return 0;

  let workingRows = cleanRows;
  const maxAttempts = Math.max(12, Object.keys(workingRows[0] || {}).length + 2);

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { error } = await sb.from(table).upsert(workingRows, { onConflict });
    if (!error) {
      return workingRows.length;
    }
    const missingCol = extractMissingColumn(error);
    if (missingCol && workingRows.some((r) => missingCol in r)) {
      workingRows = workingRows.map((r) => {
        if (!(missingCol in r)) return r;
        const copy = { ...r };
        delete copy[missingCol];
        return copy;
      });
      continue;
    }
    // Jika ada konflik unik sekunder pada sebagian baris (misal email duplikat di profiles), fallback per-chunk kecil tanpa memblokir
    if (error.code === '23505' && workingRows.length > 1) {
      const settled = await Promise.allSettled(
        workingRows.map((singleRow) => sb.from(table).upsert(singleRow, { onConflict }))
      );
      return settled.filter(
        (res) => res.status === 'fulfilled' && !res.value.error
      ).length;
    }
    console.warn(`[PT SMSI] Bulk upsert ${table}: ${extractErrorMessage(error)}`);
    return 0;
  }
  return 0;
}

async function safeUpdateRow(
  candidates: string[],
  matchColumn: string,
  matchValue: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const sb = getSb();
  const table = await resolveTable(candidates);
  const cleanPayload: Record<string, unknown> = { ...payload };
  const maxAttempts = Math.max(14, Object.keys(cleanPayload).length + 2);

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data, error } = await sb
      .from(table)
      .update(cleanPayload)
      .eq(matchColumn, matchValue)
      .select('*')
      .single();
    if (!error && data) {
      return data as Record<string, unknown>;
    }
    const missingCol = extractMissingColumn(error);
    if (missingCol && missingCol in cleanPayload) {
      delete cleanPayload[missingCol];
      continue;
    }
    throw new Error(error?.message || `Gagal mengubah data pada ${table}`);
  }
  throw new Error(`Gagal mengubah data pada ${table}`);
}

function getWibNow(): { tanggal: string; jam: string; totalMinutes: number } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    tanggal: `${map.year}-${map.month}-${map.day}`,
    jam: `${hour}:${map.minute}:${map.second}`,
    totalMinutes: Number(hour) * 60 + Number(map.minute),
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

function normalizeAccountStatus(val: unknown): UserProfile['status_akun'] {
  const lower = String(val || 'Aktif').trim().toLowerCase();
  if (lower === 'nonaktif') return 'Nonaktif';
  if (lower === 'pending') return 'Pending';
  if (lower === 'ditolak') return 'Ditolak';
  return 'Aktif';
}

function mapProfileRow(row: Record<string, unknown>): UserProfile {
  const email = String(row.email || '');
  const jabatanRaw = String(row.jabatan || '');
  const emailLower = email.trim().toLowerCase();
  const normalizedRole = normalizeRole(row.role);
  const isAdminAplikasiAccount =
    normalizedRole === 'admin_aplikasi' ||
    emailLower === 'superadmin@smsi.co.id' ||
    (normalizedRole === 'karyawan_lapangan' && /admin\s*aplikasi|super\s*admin/i.test(jabatanRaw));
  const isManagerTeknikAccount =
    normalizedRole === 'manager_teknik' ||
    emailLower === 'dirtek@smsi.co.id' ||
    (normalizedRole === 'karyawan_lapangan' && /manager\s*teknik|direktur\s*teknik/i.test(jabatanRaw));
  const isAdminKantorAccount =
    !isAdminAplikasiAccount &&
    !isManagerTeknikAccount &&
    (normalizedRole === 'admin_kantor' ||
      emailLower === 'admin@smsi.co.id' ||
      (normalizedRole === 'karyawan_lapangan' && /admin\s*kantor/i.test(jabatanRaw)));
  const resolvedRole: UserRole = isAdminAplikasiAccount
    ? 'admin_aplikasi'
    : isManagerTeknikAccount
      ? 'manager_teknik'
      : isAdminKantorAccount
        ? 'admin_kantor'
        : VALID_ROLES.includes(normalizedRole)
          ? normalizedRole
          : 'karyawan_lapangan';
  return {
    id: String(row.id || ''),
    email,
    nama_lengkap: String(row.nama_lengkap || row.email || 'Pengguna PT SMSI'),
    role: resolvedRole,
    jabatan: String(row.jabatan || ROLE_LABELS[resolvedRole]),
    jabatan_diajukan: row.jabatan_diajukan ? String(row.jabatan_diajukan) : undefined,
    status_akun: normalizeAccountStatus(row.status_akun),
    karyawan_id: row.karyawan_id ? String(row.karyawan_id) : undefined,
    foto_profil_url: row.foto_profil_url ? String(row.foto_profil_url) : undefined,
    peran_hari_ini:
      resolvedRole === 'admin_kantor'
        ? 'admin_kantor'
        : normalizeDailyFieldRole(row.peran_hari_ini),
    armada_aktif_id: row.armada_aktif_id ? String(row.armada_aktif_id) : undefined,
    tanggal_armada_aktif: row.tanggal_armada_aktif
      ? String(row.tanggal_armada_aktif).slice(0, 10)
      : undefined,
    password_plain: row.password_plain ? String(row.password_plain) : undefined,
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

function toSafeClientUser(u: UserProfile): UserProfile {
  const { password_plain: _removed, ...rest } = u;
  return rest;
}

function rememberActiveUser(u: UserProfile, token?: string): void {
  activeMemoryUser = u;
  sessionUserCache.set(u.id, u);
  if (token) sessionUserCache.set(token, u);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem('pt_smsi_active_profile');
    } catch {
      // Abaikan SecurityError jika sessionStorage diblokir iframe sandbox
    }
  }
}

function makeSupabaseToken(u: UserProfile, accessToken?: string): string {
  const token = accessToken || `supabase-session:${u.id}:${u.role}`;
  rememberActiveUser(u, token);
  return token;
}

function sanitizeRbac(
  incoming?: Partial<Record<UserRole, ModuleId[]>> | null
): Record<UserRole, ModuleId[]> {
  const base = structuredClone(DEFAULT_ROLE_PERMISSIONS);
  if (!incoming || typeof incoming !== 'object') return base;
  for (const r of OPERATIONAL_ROLES) {
    const arr = incoming[r];
    if (Array.isArray(arr)) {
      const normalized = arr.map((m) => {
        const s = String(m);
        if (s === 'makan_bbm') return 'payroll';
        if (s === 'laporan_laden') return 'proyek';
        return s;
      });
      base[r] = Array.from(
        new Set(
          normalized.filter((m): m is OperationalModuleId =>
            OPERATIONAL_MODULES.includes(m as OperationalModuleId)
          )
        )
      );
    }
  }
  base.admin_aplikasi = [...DEFAULT_ROLE_PERMISSIONS.admin_aplikasi];
  base.admin_kantor = [...DEFAULT_ROLE_PERMISSIONS.admin_kantor];
  base.direktur_utama = [...DEFAULT_ROLE_PERMISSIONS.direktur_utama];
  return base;
}

function parseRbacRows(rows: Record<string, unknown>[]): Record<UserRole, ModuleId[]> | null {
  if (!rows || rows.length === 0) return null;

  // Format A: Baris tunggal berisi JSON permissions / role_permissions / data / setting_value
  for (const row of rows) {
    const rawCandidate =
      row.permissions ?? row.role_permissions ?? row.data ?? row.config ?? row.setting_value;
    if (rawCandidate && typeof rawCandidate === 'object' && !Array.isArray(rawCandidate)) {
      return sanitizeRbac(rawCandidate as Partial<Record<UserRole, ModuleId[]>>);
    }
    if (typeof rawCandidate === 'string') {
      try {
        const parsed = JSON.parse(rawCandidate) as Partial<Record<UserRole, ModuleId[]>>;
        if (parsed && typeof parsed === 'object') return sanitizeRbac(parsed);
      } catch {
        // Lanjut ke format berikutnya
      }
    }
  }

  // Format B: Baris per role (role + modules / allowed_modules / permissions)
  const assembled: Partial<Record<UserRole, ModuleId[]>> = {};
  let foundAnyRole = false;
  for (const row of rows) {
    const roleVal = String(row.role || row.role_name || '') as UserRole;
    if (VALID_ROLES.includes(roleVal)) {
      const mods = row.modules ?? row.allowed_modules ?? row.permissions;
      if (Array.isArray(mods)) {
        assembled[roleVal] = mods as ModuleId[];
        foundAnyRole = true;
      }
    }
  }
  return foundAnyRole ? sanitizeRbac(assembled) : null;
}

async function fetchRolePermissionsFromSupabase(): Promise<Record<UserRole, ModuleId[]>> {
  try {
    const sb = getSb();

    // 1. Prioritas utama: tabel public.rbac_settings, kemudian public.role_permissions
    for (const tableName of ['rbac_settings', 'role_permissions']) {
      try {
        const { data: rbacRows, error: rbacErr } = await sb.from(tableName).select('*');
        if (!rbacErr && Array.isArray(rbacRows) && rbacRows.length > 0) {
          const parsed = parseRbacRows(rbacRows as Record<string, unknown>[]);
          if (parsed) return parsed;
        }
      } catch (err) {
        console.warn(`[PT SMSI] Gagal memuat tabel ${tableName}: ${extractErrorMessage(err)}`);
      }
    }

    // 2. Fallback persistent via entri terbaru Matriks RBAC di audit_logs
    try {
      const { data: logRows } = await sb
        .from('audit_logs')
        .select('detail, waktu')
        .eq('entitas_id', 'rbac-config')
        .order('waktu', { ascending: false })
        .limit(1);

      if (Array.isArray(logRows) && logRows.length > 0 && logRows[0]?.detail) {
        try {
          const parsed = JSON.parse(String(logRows[0].detail)) as Partial<Record<UserRole, ModuleId[]>>;
          return sanitizeRbac(parsed);
        } catch {
          // Abaikan jika bukan JSON
        }
      }
    } catch (err) {
      console.warn(`[PT SMSI] Gagal memuat audit_logs RBAC: ${extractErrorMessage(err)}`);
    }
  } catch (err) {
    console.warn(`[PT SMSI] Supabase belum siap untuk RBAC: ${extractErrorMessage(err)}`);
  }

  return structuredClone(DEFAULT_ROLE_PERMISSIONS);
}

async function fetchOrderedProfiles(): Promise<Record<string, unknown>[]> {
  return safeSelectAll(
    ['profiles'],
    { column: 'created_at', ascending: true },
    { columns: 'id,email,nama_lengkap,role,jabatan,status_akun,peran_hari_ini,karyawan_id,no_hp,created_at' }
  );
}

let fieldStaffSeedPromise: Promise<number> | null = null;
async function ensureSeededFieldStaffProfiles(force = false): Promise<number> {
  if (!isSupabaseConfigured || !supabase) return 0;
  if (!force && fieldStaffSeedPromise) return fieldStaffSeedPromise;

  const task = (async () => {
    try {
      const seedMarker = await loadCloudDoc<{ done?: boolean }>('pt_smsi_seed_30_staff_v1', () => ({}));
      const [existingProfiles, existingKaryawan] = await Promise.all([
        fetchOrderedProfiles(),
        safeSelectAll(['karyawan']),
      ]);

      const existingNames = new Set(
        existingProfiles.map((p) => String(p.nama_lengkap || '').trim().toUpperCase())
      );
      const existingEmails = new Set(
        existingProfiles.map((p) => String(p.email || '').trim().toLowerCase())
      );
      const karByName = new Map(
        existingKaryawan.map((k) => [String(k.nama || '').trim().toUpperCase(), String(k.id)])
      );

      const missingNames = PT_SMSI_FIELD_STAFF_NAMES.filter((name) => {
        const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}.smsi@smsi.co.id`;
        const altSlug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@smsi.co.id`;
        return (
          !existingNames.has(name.toUpperCase()) &&
          !existingEmails.has(slug) &&
          !existingEmails.has(altSlug)
        );
      });

      if (!force && seedMarker?.done && missingNames.length < 25) {
        return 0;
      }
      if (missingNames.length === 0) {
        await saveCloudDoc('pt_smsi_seed_30_staff_v1', { done: true }).catch(() => {});
        return 0;
      }

      const nowIso = new Date().toISOString();
      let insertedCount = 0;

      for (let i = 0; i < missingNames.length; i += 8) {
        const slice = missingNames.slice(i, i + 8);
        const settled = await Promise.allSettled(
          slice.map(async (rawName) => {
            const upperName = rawName.toUpperCase();
            const seqIdx = PT_SMSI_FIELD_STAFF_NAMES.indexOf(rawName) + 1;
            const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
            const email = `${slug}@smsi.co.id`;
            const karId =
              karByName.get(upperName) || toDeterministicUuid(`pt-smsi-kar-${upperName.toLowerCase()}`);

            if (!karByName.has(upperName)) {
              await safeUpsertRow(['karyawan'], {
                id: karId,
                nik: `SMSI-${String(seqIdx).padStart(3, '0')}`,
                nik_karyawan: `SMSI-${String(seqIdx).padStart(3, '0')}`,
                nama: upperName,
                jabatan: 'Teknisi Lapangan',
                divisi: 'Operasional Jaringan',
                no_hp: '-',
                gaji_pokok: 4500000,
                status_aktif: true,
                created_at: nowIso,
              });
            }

            const profId = toDeterministicUuid(`pt-smsi-prof-${upperName.toLowerCase()}`);
            await safeUpsertRow(['profiles'], {
              id: profId,
              email,
              nama_lengkap: upperName,
              role: 'karyawan_lapangan',
              jabatan: 'Teknisi Lapangan',
              peran_hari_ini: 'karyawan_lapangan',
              status_akun: 'Aktif',
              password_plain: 'smsi1234',
              karyawan_id: karId,
              izin_modul: ['dashboard_karyawan'],
              created_at: nowIso,
            });
          })
        );
        for (const r of settled) {
          if (r.status === 'fulfilled') insertedCount += 1;
        }
      }

      await saveCloudDoc('pt_smsi_seed_30_staff_v1', { done: true }).catch(() => {});
      return insertedCount;
    } catch {
      return 0;
    }
  })();

  if (!force) {
    fieldStaffSeedPromise = task;
  }
  return task;
}

export async function preloadSupabaseProfiles(): Promise<UserProfile[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const rows = await fetchOrderedProfiles();
    return rows.map(mapProfileRow);
  } catch {
    return [];
  }
}

function withTimeout<T>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      reject(new Error(`Batas waktu habis (${ms}ms): ${label}`));
    }, ms);
    Promise.resolve(promise).then(
      (value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        globalThis.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function parseSessionToken(token?: string): {
  isLocalToken: boolean;
  isDemoToken: boolean;
  lookupId: string | null;
  lookupRole: UserRole | null;
} {
  if (!token) {
    return { isLocalToken: false, isDemoToken: false, lookupId: null, lookupRole: null };
  }
  const isLocalToken =
    token.startsWith('supabase-session:') || token.startsWith('spa-session:');
  if (!isLocalToken) {
    return { isLocalToken: false, isDemoToken: false, lookupId: null, lookupRole: null };
  }

  const parts = token.split(':');
  const part1 = parts[1] || '';
  const part2 = parts[2] || '';

  // Format instan demo: supabase-session:demo-<role>:<timestamp>
  if (part1.startsWith('demo-')) {
    const extracted = part1.slice('demo-'.length);
    const validRole = VALID_ROLES.includes(extracted as UserRole)
      ? (extracted as UserRole)
      : VALID_ROLES.includes(part2 as UserRole)
        ? (part2 as UserRole)
        : null;
    return {
      isLocalToken: true,
      isDemoToken: true,
      lookupId: part1,
      lookupRole: validRole,
    };
  }

  // Format standar: supabase-session:<id>:<role> atau spa-session:<id>:<role>
  const validRole = VALID_ROLES.includes(part2 as UserRole)
    ? (part2 as UserRole)
    : VALID_ROLES.includes(part1 as UserRole)
      ? (part1 as UserRole)
      : null;

  return {
    isLocalToken: true,
    isDemoToken: false,
    lookupId: part1 || null,
    lookupRole: validRole,
  };
}

async function resolveCurrentUser(token?: string): Promise<UserProfile> {
  const sb = getSb();
  const { isLocalToken, isDemoToken, lookupId, lookupRole } = parseSessionToken(token);

  // 1. Cek sesi supabase.auth.getSession() terlebih dahulu jika bukan token akun demo/lokal
  if (!isLocalToken) {
    try {
      const { data: sessionData } = await withTimeout(
        sb.auth.getSession(),
        1500,
        'cek sesi Supabase Auth'
      );
      const sessionUser = sessionData?.session?.user;
      if (sessionUser) {
        if (sessionUserCache.has(sessionUser.id)) {
          return sessionUserCache.get(sessionUser.id)!;
        }
        try {
          const { data: prof } = await withTimeout(
            sb.from('profiles').select('*').eq('id', sessionUser.id).maybeSingle(),
            1500,
            'lookup profil sesi Auth'
          );
          if (prof) {
            const mapped = mapProfileRow(prof as Record<string, unknown>);
            rememberActiveUser(mapped, token || sessionData.session?.access_token);
            return mapped;
          }
        } catch (err) {
          console.warn(`[PT SMSI] Gagal memuat profil sesi Auth: ${extractErrorMessage(err)}`);
        }
        const fallbackAuthProfile: UserProfile = {
          id: sessionUser.id,
          email: sessionUser.email || '',
          nama_lengkap:
            (sessionUser.user_metadata?.nama_lengkap as string) ||
            sessionUser.email?.split('@')[0] ||
            'Pengguna PT SMSI',
          role: normalizeRole(sessionUser.user_metadata?.role),
          jabatan: (sessionUser.user_metadata?.jabatan as string) || 'Staf Operasional',
          status_akun: 'Aktif',
          created_at: sessionUser.created_at || new Date().toISOString(),
        };
        rememberActiveUser(fallbackAuthProfile, token || sessionData.session?.access_token);
        return fallbackAuthProfile;
      }
    } catch (err) {
      console.warn(`[PT SMSI] getSession dilewati: ${extractErrorMessage(err)}`);
    }
  }

  // 2. Baca cache / state user aktif di memori aplikasi (instan 0ms, aman untuk akun demo & iframe sandbox)
  if (token && sessionUserCache.has(token)) {
    return sessionUserCache.get(token)!;
  }

  if (lookupId && sessionUserCache.has(lookupId)) {
    return sessionUserCache.get(lookupId)!;
  }

  if (activeMemoryUser && (!lookupRole || activeMemoryUser.role === lookupRole)) {
    if (token) sessionUserCache.set(token, activeMemoryUser);
    return activeMemoryUser;
  }

  // 3. Jika token demo instan, langsung kembalikan profil role demo tanpa query blocking
  if (isDemoToken && lookupRole) {
    const instantProfile = buildDefaultDemoProfile(lookupRole);
    rememberActiveUser(instantProfile, token);
    return instantProfile;
  }

  // 4. Jika ada UUID profil di token, coba lookup langsung ke public.profiles
  if (lookupId && isUuid(lookupId)) {
    try {
      const { data } = await withTimeout(
        sb.from('profiles').select('*').eq('id', lookupId).maybeSingle(),
        1800,
        'lookup profil sesi'
      );
      if (data) {
        const mapped = mapProfileRow(data as Record<string, unknown>);
        const effectiveMapped: UserProfile =
          lookupRole === 'admin_kantor'
            ? { ...mapped, role: 'admin_kantor', peran_hari_ini: 'admin_kantor' }
            : lookupRole === 'admin_aplikasi'
              ? { ...mapped, role: 'admin_aplikasi', peran_hari_ini: undefined }
              : lookupRole === 'manager_teknik'
                ? { ...mapped, role: 'manager_teknik', peran_hari_ini: undefined }
                : mapped;
        rememberActiveUser(effectiveMapped, token);
        return effectiveMapped;
      }
    } catch (err) {
      console.warn(`[PT SMSI] Gagal lookup profil sesi: ${extractErrorMessage(err)}`);
    }
  }

  // 5. Fallback token JWT Supabase Auth bila getSession belum berisi token tsb
  if (token && !isLocalToken) {
    try {
      const { data: authRes } = await withTimeout(
        sb.auth.getUser(token),
        1800,
        'verifikasi sesi Supabase Auth'
      );
      const authUser = authRes?.user;
      if (authUser) {
        try {
          const { data: prof } = await withTimeout(
            sb.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
            1500,
            'lookup profil pengguna'
          );
          if (prof) {
            const mapped = mapProfileRow(prof as Record<string, unknown>);
            rememberActiveUser(mapped, token);
            return mapped;
          }
        } catch (err) {
          console.warn(`[PT SMSI] Gagal memuat profil user: ${extractErrorMessage(err)}`);
        }
        const fallbackAuthProfile: UserProfile = {
          id: authUser.id,
          email: authUser.email || '',
          nama_lengkap:
            (authUser.user_metadata?.nama_lengkap as string) ||
            authUser.email?.split('@')[0] ||
            'Pengguna PT SMSI',
          role: normalizeRole(authUser.user_metadata?.role),
          jabatan: (authUser.user_metadata?.jabatan as string) || 'Staf Operasional',
          status_akun: 'Aktif',
          created_at: authUser.created_at || new Date().toISOString(),
        };
        rememberActiveUser(fallbackAuthProfile, token);
        return fallbackAuthProfile;
      }
    } catch (err) {
      console.warn(`[PT SMSI] getUser dilewati: ${extractErrorMessage(err)}`);
    }
  }

  // 6. Lookup profil berdasarkan role jika tersedia, atau langsung fallback ke profil role bawaan
  if (lookupRole) {
    try {
      const { data: byRole } = await withTimeout(
        sb.from('profiles').select('*').eq('role', lookupRole).limit(1).maybeSingle(),
        1800,
        'lookup profil berdasarkan peran'
      );
      if (byRole) {
        const mapped = mapProfileRow(byRole as Record<string, unknown>);
        rememberActiveUser(mapped, token);
        return mapped;
      }
    } catch (err) {
      console.warn(`[PT SMSI] Gagal lookup profil role ${lookupRole}: ${extractErrorMessage(err)}`);
    }
    const fallbackByRole = buildDefaultDemoProfile(lookupRole);
    rememberActiveUser(fallbackByRole, token);
    return fallbackByRole;
  }

  // 7. Fallback akhir ke activeMemoryUser / akun demo default agar query RLS anon key tetap berjalan
  if (activeMemoryUser) {
    return activeMemoryUser;
  }

  const emergencyUser = buildDefaultDemoProfile('admin_aplikasi');
  rememberActiveUser(emergencyUser, token);
  return emergencyUser;
}

async function insertAuditLog(
  actor: Pick<UserProfile, 'id' | 'nama_lengkap' | 'role'>,
  aksi: AuditAction,
  modul: string,
  entitasId: string,
  ringkasan: string,
  detail?: string
): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const actorName = actor.nama_lengkap || 'Sistem PT SMSI';
    const actorRole = actor.role || 'karyawan_lapangan';
    await safeInsertRow(['audit_logs', 'audit_trail'], {
      id: newUuid(),
      waktu: nowIso,
      created_at: nowIso,
      user_id: toNullableUuid(actor.id),
      user_name: actorName,
      nama_user: actorName,
      user_role: actorRole,
      role_user: actorRole,
      aksi,
      modul,
      entitas_id: entitasId,
      ringkasan,
      detail: detail ?? ringkasan,
    });
  } catch {
    // Jangan gagalkan transaksi utama jika log audit gagal ditulis
  }
}

async function recordSupabaseCashFlow(params: {
  tanggal: string;
  rekening_id: string;
  tipe: 'MASUK' | 'KELUAR';
  kategori: string;
  nominal: number;
  keterangan: string;
  referensi_modul: string;
  referensi_id?: string;
  user: UserProfile;
}): Promise<ArusKas> {
  const sb = getSb();
  const numNominal = Number(params.nominal);
  if (!Number.isFinite(numNominal) || numNominal <= 0) {
    throw new Error('Nominal arus kas harus lebih besar dari 0.');
  }

  const { data: rekBefore, error: rekErr } = await sb
    .from('rekening')
    .select('*')
    .eq('id', params.rekening_id)
    .single();
  if (rekErr || !rekBefore) {
    throw new Error('Rekening bank tidak ditemukan di Supabase.');
  }

  const rekDisplayName = String(rekBefore.nama_bank || rekBefore.nama_rekening || 'Rekening');
  const saldoBefore = Number(rekBefore.saldo_berjalan || 0);
  if (params.tipe === 'KELUAR' && saldoBefore < numNominal) {
    throw new Error(
      `Saldo rekening ${rekDisplayName} (Rp ${saldoBefore.toLocaleString('id-ID')}) tidak mencukupi.`
    );
  }

  const inserted = await safeInsertRow(['arus_kas'], {
    id: newUuid(),
    tanggal: params.tanggal,
    rekening_id: params.rekening_id,
    tipe: params.tipe,
    kategori: params.kategori,
    nominal: numNominal,
    keterangan: params.keterangan,
    referensi_modul: params.referensi_modul,
    referensi_id: toNullableUuid(params.referensi_id),
    created_by: toNullableUuid(params.user.id),
    created_at: new Date().toISOString(),
  });

  // Cek apakah trigger trg_sync_saldo_rekening di Supabase sudah memperbarui saldo_berjalan.
  // Jika belum ada trigger (saldo_berjalan tidak berubah), update secara eksplisit tanpa double-counting.
  const { data: rekAfter } = await sb
    .from('rekening')
    .select('saldo_berjalan')
    .eq('id', params.rekening_id)
    .single();
  const saldoAfter = Number(rekAfter?.saldo_berjalan ?? saldoBefore);
  const expectedSaldo =
    params.tipe === 'MASUK' ? saldoBefore + numNominal : saldoBefore - numNominal;

  if (Math.abs(saldoAfter - saldoBefore) < 0.001) {
    await sb
      .from('rekening')
      .update({ saldo_berjalan: expectedSaldo })
      .eq('id', params.rekening_id);
  }

  return {
    id: String(inserted.id),
    tanggal: String(inserted.tanggal),
    rekening_id: String(inserted.rekening_id),
    nama_bank: rekDisplayName,
    tipe: inserted.tipe as 'MASUK' | 'KELUAR',
    kategori: String(inserted.kategori),
    nominal: Number(inserted.nominal),
    keterangan: String(inserted.keterangan || ''),
    referensi_modul: String(inserted.referensi_modul || params.referensi_modul),
    referensi_id: inserted.referensi_id ? String(inserted.referensi_id) : undefined,
    created_by: String(inserted.created_by || params.user.id),
    created_by_name: params.user.nama_lengkap,
    created_at: String(inserted.created_at),
  };
}

async function ensureSupabaseLinkedKaryawan(user: UserProfile): Promise<string> {
  const sb = getSb();
  if (user.karyawan_id && isUuid(user.karyawan_id)) {
    const { data } = await sb
      .from('karyawan')
      .select('id')
      .eq('id', user.karyawan_id)
      .maybeSingle();
    if (data?.id) return String(data.id);
  }

  const allKar = await safeSelectAll(['karyawan']);
  const byName = allKar.find(
    (k) => String(k.nama || '').trim().toLowerCase() === user.nama_lengkap.trim().toLowerCase()
  );
  if (byName?.id) {
    return String(byName.id);
  }

  const newKarId = newUuid();
  const nextNum = String(allKar.length + 1).padStart(3, '0');
  const genNik = `SMSI-${nextNum}-${Math.floor(100 + Math.random() * 900)}`;
  await safeInsertRow(['karyawan'], {
    id: newKarId,
    nik: genNik,
    nik_karyawan: genNik,
    nama: user.nama_lengkap,
    jabatan: user.jabatan || 'Teknisi Lapangan PLN',
    divisi: 'Operasional Jaringan',
    no_hp: '-',
    gaji_pokok: 4500000,
    status_aktif: true,
    created_at: new Date().toISOString(),
  });

  try {
    await safeInsertRow(['kinerja_karyawan'], {
      periode_bulan: new Date().toISOString().slice(0, 7),
      karyawan_id: newKarId,
      skor_disiplin_absensi: 85,
      skor_produktivitas: 85,
      skor_produktivitas_lapangan: 85,
      skor_k3_nota: 85,
      skor_kepatuhan_k3_nota: 85,
      persentase_total: 85,
      catatan_penilai: 'Karyawan baru terdaftar',
      catatan_evaluasi: 'Karyawan baru terdaftar',
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Abaikan jika baris kinerja awal sudah dibuat
  }

  return newKarId;
}

async function fetchFullDatasetForUser(
  currentUser: UserProfile,
  options?: { priorityOnly?: boolean; moduleId?: ModuleId }
): Promise<AppDataset> {
  const priorityOnly = Boolean(options?.priorityOnly && options?.moduleId);
  const mod = options?.moduleId;

  const needFinance = !priorityOnly || mod === 'dashboard' || mod === 'arus_kas' || mod === 'pengeluaran' || mod === 'piutang';
  const needHr = !priorityOnly || mod === 'dashboard' || mod === 'payroll' || mod === 'dashboard_karyawan' || mod === 'rotasi_mandor';
  const needWarehouse = !priorityOnly || mod === 'dashboard' || mod === 'material' || mod === 'gudang_pengajuan' || mod === 'proyek';
  const needFleet = !priorityOnly || mod === 'dashboard' || mod === 'driver_armada' || mod === 'persiapan_keberangkatan';
  const needAudit = !priorityOnly || mod === 'dashboard' || mod === 'kelola_pengguna';
  const needProjects = !priorityOnly || mod === 'dashboard' || mod === 'proyek' || mod === 'progres_pekerjaan' || mod === 'persiapan_keberangkatan' || mod === 'rotasi_mandor';
  const needProfiles = !priorityOnly || mod === 'kelola_pengguna' || mod === 'dashboard';

  const emptyRows = () => Promise.resolve([] as Record<string, unknown>[]);
  const safeArray = <T,>(val: T[] | null | undefined): T[] => (Array.isArray(val) ? val : []);

  const settled = await Promise.allSettled([
    needFinance ? safeSelectAll(['rekening'], { column: 'created_at', ascending: true }) : emptyRows(),
    needFinance ? safeSelectAll(['arus_kas'], { column: 'created_at', ascending: false }, { limit: 250 }) : emptyRows(),
    needFinance ? safeSelectAll(['kategori_pengeluaran'], { column: 'nama', ascending: true }) : emptyRows(),
    needFinance ? safeSelectAll(['pengeluaran'], { column: 'created_at', ascending: false }, { limit: 250 }) : emptyRows(),
    needHr || needProjects ? safeSelectAll(['karyawan'], { column: 'created_at', ascending: true }) : emptyRows(),
    needHr ? safeSelectMergedTables(['makan_bbm', 'klaim_makan_bbm'], { column: 'created_at', ascending: false }, { limit: 200 }) : emptyRows(),
    needWarehouse ? safeSelectAll(['material', 'material_stok', 'material_jaringan'], { column: 'nama_material', ascending: true }) : emptyRows(),
    needWarehouse ? safeSelectAll(['material_transaksi'], { column: 'created_at', ascending: false }, { limit: 150 }) : emptyRows(),
    needFleet ? safeSelectAll(['armada'], { column: 'created_at', ascending: true }) : emptyRows(),
    needFleet ? safeSelectAll(['servis_armada', 'perawatan_armada'], { column: 'created_at', ascending: false }, { limit: 200 }) : emptyRows(),
    needHr || needFinance ? safeSelectMergedTables(['payroll', 'gaji_karyawan'], { column: 'created_at', ascending: false }, { limit: 200 }) : emptyRows(),
    needFinance ? safeSelectAll(['piutang'], { column: 'created_at', ascending: false }, { limit: 200 }) : emptyRows(),
    needAudit ? safeSelectMergedTables(['audit_logs', 'audit_trail'], { column: 'created_at', ascending: false }, { limit: 50 }) : emptyRows(),
    needHr ? safeSelectMergedTables(['pengaturan_absensi', 'lokasi_perusahaan']) : emptyRows(),
    needHr ? safeSelectAll(['absensi', 'absensi_karyawan'], { column: 'created_at', ascending: false }, { limit: 50 }) : emptyRows(),
    needHr ? safeSelectAll(['kinerja_karyawan']) : emptyRows(),
    needProfiles ? fetchOrderedProfiles() : emptyRows(),
    fetchRolePermissionsFromSupabase(),
    needWarehouse ? safeSelectOptionalTable('material_jaringan') : emptyRows(),
    needProjects ? loadAllProyekUnified() : Promise.resolve([] as Proyek[]),
    needWarehouse ? loadCloudDoc<PengajuanAlat[]>('pengajuan_alat', createInitialPengajuanAlat) : Promise.resolve([] as PengajuanAlat[]),
    needWarehouse ? loadCloudDoc<InventarisFasilitas[]>('inventaris_fasilitas', createInitialInventarisFasilitas) : Promise.resolve([] as InventarisFasilitas[]),
    needProjects || needHr ? loadCloudDoc<RotasiMandorState>('rotasi_mandor', createInitialRotasiMandor) : Promise.resolve(createInitialRotasiMandor()),
    needProjects ? loadCloudDoc<LaporanLaden[]>('laporan_laden', createInitialLaporanLaden) : Promise.resolve([] as LaporanLaden[]),
    needProjects ? loadCloudDoc<ManifestKeberangkatan[]>('manifest_keberangkatan', createInitialManifestKeberangkatan) : Promise.resolve([] as ManifestKeberangkatan[]),
    needProjects || needFleet ? loadCloudDoc<PersiapanKeberangkatan[]>('persiapan_keberangkatan', () => []) : Promise.resolve([] as PersiapanKeberangkatan[]),
    needWarehouse || needProjects ? loadCloudDoc<AlatDibawaLog[]>('alat_dibawa', createInitialAlatDibawa) : Promise.resolve([] as AlatDibawaLog[]),
    needFleet ? loadCloudDoc<Armada[]>('armada_meta', () => []) : Promise.resolve([] as Armada[]),
    needFleet ? loadCloudDoc<LogPemakaianArmada[]>('log_pemakaian_armada', () => []) : Promise.resolve([] as LogPemakaianArmada[]),
    loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []),
    needWarehouse ? safeSelectOptionalTable('gudang_alat') : emptyRows(),
    needProjects ? safeSelectOptionalTable('operasional_lapangan', { limit: 100 }) : emptyRows(),
    needProjects || needHr ? safeSelectOptionalTable('tim_lapangan') : emptyRows(),
    needFleet ? safeSelectOptionalTable('log_pemakaian_armada', { limit: 50 }) : emptyRows(),
    needProjects ? safeSelectOptionalTable('log_progres_pekerjaan', { limit: 200 }) : emptyRows(),
    needProjects ? loadCloudDoc<Proyek[]>('completed_jobs_archive', () => []) : Promise.resolve([] as Proyek[]),
  ]);

  const rawRekening = safeArray(settledValue(settled[0] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawArusKas = safeArray(settledValue(settled[1] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawKategori = safeArray(settledValue(settled[2] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawPengeluaran = safeArray(settledValue(settled[3] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawKaryawan = safeArray(settledValue(settled[4] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawMakanBbm = safeArray(settledValue(settled[5] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawMaterial = safeArray(settledValue(settled[6] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawMaterialTrx = safeArray(settledValue(settled[7] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawArmada = safeArray(settledValue(settled[8] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawServis = safeArray(settledValue(settled[9] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawPayroll = safeArray(settledValue(settled[10] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawPiutang = safeArray(settledValue(settled[11] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawAuditLogs = safeArray(settledValue(settled[12] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawPengaturanAbsensi = safeArray(settledValue(settled[13] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawAbsensi = safeArray(settledValue(settled[14] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawKinerja = safeArray(settledValue(settled[15] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawProfiles = safeArray(settledValue(settled[16] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rolePermissions = settledValue(
    settled[17] as PromiseSettledResult<Record<UserRole, ModuleId[]>>,
    structuredClone(DEFAULT_ROLE_PERMISSIONS)
  );
  const rawMaterialJaringanPrefetched = safeArray(settledValue(settled[18] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const proyekList = safeArray(settledValue(settled[19] as PromiseSettledResult<Proyek[]>, []));
  const pengajuanAlatList = safeArray(settledValue(settled[20] as PromiseSettledResult<PengajuanAlat[]>, []));
  const inventarisFasilitasList = safeArray(settledValue(settled[21] as PromiseSettledResult<InventarisFasilitas[]>, []));
  const rotasiMandorState = settledValue(settled[22] as PromiseSettledResult<RotasiMandorState>, createInitialRotasiMandor());
  const laporanLadenList = safeArray(settledValue(settled[23] as PromiseSettledResult<LaporanLaden[]>, []));
  const manifestKeberangkatanList = safeArray(settledValue(settled[24] as PromiseSettledResult<ManifestKeberangkatan[]>, []));
  const persiapanKeberangkatanDocs = safeArray(settledValue(settled[25] as PromiseSettledResult<PersiapanKeberangkatan[]>, []));
  const alatDibawaList = safeArray(settledValue(settled[26] as PromiseSettledResult<AlatDibawaLog[]>, []));
  const armadaMetaUnits = safeArray(settledValue(settled[27] as PromiseSettledResult<Armada[]>, []));
  const storedLogPemakaian = safeArray(settledValue(settled[28] as PromiseSettledResult<LogPemakaianArmada[]>, []));
  const storedNotifikasi = safeArray(settledValue(settled[29] as PromiseSettledResult<NotifikasiSistem[]>, []));
  const rawGudangAlat = safeArray(settledValue(settled[30] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawOperasionalLapangan = safeArray(settledValue(settled[31] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawTimLapangan = safeArray(settledValue(settled[32] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawLogPemakaian = safeArray(settledValue(settled[33] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const rawLogProgresPekerjaan = safeArray(settledValue(settled[34] as PromiseSettledResult<Record<string, unknown>[]>, []));
  const completedJobsArchive = safeArray(settledValue(settled[35] as PromiseSettledResult<Proyek[]>, []));

  const profileMap = new Map<string, UserProfile>();
  for (const row of rawProfiles) {
    const p = mapProfileRow(row);
    profileMap.set(p.id, p);
  }

  const rekeningList: Rekening[] = rawRekening.map((r) => ({
    id: String(r.id),
    nama_bank: String(r.nama_bank || r.nama_rekening || ''),
    nomor_rekening: String(r.nomor_rekening || ''),
    saldo_awal: Number(r.saldo_awal || 0),
    saldo_berjalan: Number(r.saldo_berjalan || 0),
    created_at: String(r.created_at || ''),
  }));
  const rekeningMap = new Map(rekeningList.map((r) => [r.id, r]));

  const karyawanList: Karyawan[] = rawKaryawan.map((k) => {
    const matchedProfile = Array.from(profileMap.values()).find(
      (p) =>
        p.karyawan_id === String(k.id) ||
        p.nama_lengkap.trim().toLowerCase() === String(k.nama || '').trim().toLowerCase()
    );
    return {
      id: String(k.id),
      nik: String(k.nik || k.nik_karyawan || ''),
      nama: String(k.nama || ''),
      jabatan: String(k.jabatan || ''),
      divisi: String(k.divisi || ''),
      no_hp: String(k.no_hp || ''),
      gaji_pokok: Number(k.gaji_pokok || 0),
      status_aktif: k.status_aktif !== false,
      foto_profil_url: k.foto_profil_url
        ? String(k.foto_profil_url)
        : matchedProfile?.foto_profil_url,
      created_at: String(k.created_at || ''),
    };
  });
  const karyawanMap = new Map(karyawanList.map((k) => [k.id, k]));

  const materialMapById = new Map<string, Material>();
  for (const m of [...rawMaterial, ...rawMaterialJaringanPrefetched]) {
    const id = String(m.id || '');
    if (!id || materialMapById.has(id)) continue;
    materialMapById.set(id, {
      id,
      kode_material: String(m.kode_material || m.kode || ''),
      nama_material: String(m.nama_material || m.nama || ''),
      satuan: String(m.satuan || 'Unit'),
      stok_saat_ini: Number(m.stok_saat_ini ?? m.stok_tersedia ?? m.stok ?? 0),
      stok_minimum: Number(m.stok_minimum ?? m.stok_min ?? 0),
      harga_satuan_terakhir: Number(m.harga_satuan_terakhir ?? m.harga_satuan ?? 0),
      lokasi_gudang: String(m.lokasi_gudang || m.lokasi || 'Gudang Utama PT SMSI'),
      foto_url: m.foto_url ? String(m.foto_url) : undefined,
      updated_at: String(m.updated_at || new Date().toISOString()),
    });
  }
  const materialList: Material[] = Array.from(materialMapById.values());
  const materialMap = new Map(materialList.map((m) => [m.id, m]));

  const armadaList: Armada[] = rawArmada.map((a) => {
    const rawLat = a.lat !== null && a.lat !== undefined && a.lat !== '' ? Number(a.lat) : null;
    const rawLng = a.lng !== null && a.lng !== undefined && a.lng !== '' ? Number(a.lng) : null;
    const rawSpeed =
      a.kecepatan_kmh !== null && a.kecepatan_kmh !== undefined && a.kecepatan_kmh !== ''
        ? Number(a.kecepatan_kmh)
        : null;
    const rawStatus = String(a.status_gps || '').trim();
    const statusGps: Armada['status_gps'] =
      rawStatus === 'Dalam Perjalanan' || rawStatus === 'Tiba di Lokasi' || rawStatus === 'Standby'
        ? rawStatus
        : undefined;
    const rawKondisiCrane = String(a.kondisi_crane || '').trim();
    const kondisiCrane: CraneCondition | undefined =
      rawKondisiCrane === 'Normal' ||
      rawKondisiCrane === 'Perlu Servis' ||
      rawKondisiCrane === 'Kritis'
        ? rawKondisiCrane
        : undefined;
    return {
      id: String(a.id),
      kode_unit: String(a.kode_unit || a.code_unit || ''),
      code_unit: a.code_unit ? String(a.code_unit) : a.kode_unit ? String(a.kode_unit) : undefined,
      nama_unit: String(a.nama_unit || a.nama_kendaraan || ''),
      jenis: (a.jenis as Armada['jenis']) || 'Kendaraan Operasional',
      kategori_armada: a.kategori_armada ? (String(a.kategori_armada) as FleetCategory) : undefined,
      punya_crane: a.punya_crane !== undefined ? Boolean(a.punya_crane) : undefined,
      plat_nomor: String(a.plat_nomor || '-'),
      pemegang: String(a.pemegang || ''),
      kondisi: (a.kondisi as Armada['kondisi']) || 'Baik',
      foto_url: a.foto_url ? String(a.foto_url) : undefined,
      tgl_ganti_oli_mesin: a.tgl_ganti_oli_mesin ? String(a.tgl_ganti_oli_mesin) : undefined,
      tgl_ganti_oli_matic: a.tgl_ganti_oli_matic ? String(a.tgl_ganti_oli_matic) : undefined,
      tgl_ganti_oli_gardan: a.tgl_ganti_oli_gardan ? String(a.tgl_ganti_oli_gardan) : undefined,
      tgl_ganti_ban: a.tgl_ganti_ban ? String(a.tgl_ganti_ban) : undefined,
      kondisi_crane: kondisiCrane,
      catatan_driver: a.catatan_driver ? String(a.catatan_driver) : undefined,
      driver_aktif: a.driver_aktif ? String(a.driver_aktif) : undefined,
      updated_driver_at: a.updated_driver_at ? String(a.updated_driver_at) : undefined,
      lat: rawLat !== null && Number.isFinite(rawLat) ? rawLat : null,
      lng: rawLng !== null && Number.isFinite(rawLng) ? rawLng : null,
      kecepatan_kmh: rawSpeed !== null && Number.isFinite(rawSpeed) ? rawSpeed : null,
      status_gps: statusGps,
      last_gps_update: a.last_gps_update ? String(a.last_gps_update) : null,
      created_at: String(a.created_at || ''),
    };
  });
  const armadaMap = new Map(armadaList.map((a) => [a.id, a]));

  const arusKasList: ArusKas[] = rawArusKas.map((a) => {
    const rek = rekeningMap.get(String(a.rekening_id));
    const creator = a.created_by ? profileMap.get(String(a.created_by)) : undefined;
    return {
      id: String(a.id),
      tanggal: String(a.tanggal || ''),
      rekening_id: String(a.rekening_id || ''),
      nama_bank: rek?.nama_bank || String(a.nama_bank || 'Rekening'),
      tipe: (a.tipe as 'MASUK' | 'KELUAR') || 'KELUAR',
      kategori: String(a.kategori || ''),
      nominal: Number(a.nominal || 0),
      keterangan: String(a.keterangan || ''),
      referensi_modul: String(a.referensi_modul || 'Manual'),
      referensi_id: a.referensi_id ? String(a.referensi_id) : undefined,
      created_by: String(a.created_by || ''),
      created_by_name: creator?.nama_lengkap || (a.created_by_name ? String(a.created_by_name) : 'Sistem'),
      created_at: String(a.created_at || ''),
    };
  });

  const kategoriList: KategoriPengeluaran[] = rawKategori.map((k) => ({
    id: String(k.id),
    nama: String(k.nama || ''),
    deskripsi: String(k.deskripsi || ''),
    is_default: Boolean(k.is_default),
  }));

  const pengeluaranList: Pengeluaran[] = rawPengeluaran.map((p) => {
    const creator = p.created_by ? profileMap.get(String(p.created_by)) : undefined;
    const approver = p.approved_by ? profileMap.get(String(p.approved_by)) : undefined;
    return {
      id: String(p.id),
      tanggal: String(p.tanggal || ''),
      kategori: String(p.kategori || ''),
      uraian: String(p.uraian || ''),
      lokasi_proyek: String(p.lokasi_proyek || ''),
      nominal: Number(p.nominal || 0),
      status: (p.status as Pengeluaran['status']) || 'Diajukan',
      catatan_approval: p.catatan_approval ? String(p.catatan_approval) : undefined,
      rekening_id: p.rekening_id ? String(p.rekening_id) : undefined,
      foto_nota_url: p.foto_nota_url ? String(p.foto_nota_url) : undefined,
      created_by: String(p.created_by || ''),
      created_by_name:
        creator?.nama_lengkap || (p.created_by_name ? String(p.created_by_name) : 'Supervisor'),
      approved_by: p.approved_by ? String(p.approved_by) : undefined,
      approved_by_name:
        approver?.nama_lengkap || (p.approved_by_name ? String(p.approved_by_name) : undefined),
      approved_at: p.approved_at ? String(p.approved_at) : undefined,
      paid_at: p.paid_at ? String(p.paid_at) : undefined,
      created_at: String(p.created_at || ''),
    };
  });

  const makanBbmList: MakanBbm[] = rawMakanBbm.map((m) => {
    const kar = karyawanMap.get(String(m.karyawan_id));
    const creator = m.created_by ? profileMap.get(String(m.created_by)) : undefined;
    return {
      id: String(m.id),
      tanggal: String(m.tanggal || ''),
      karyawan_id: String(m.karyawan_id || ''),
      nama_karyawan: kar?.nama || String(m.nama_karyawan || 'Karyawan'),
      jenis: (m.jenis as MakanBbm['jenis']) || 'Uang Makan',
      nominal: Number(m.nominal || 0),
      lokasi_proyek: String(m.lokasi_proyek || ''),
      keterangan: String(m.keterangan || ''),
      foto_nota_url: m.foto_nota_url ? String(m.foto_nota_url) : undefined,
      rekening_id: m.rekening_id ? String(m.rekening_id) : undefined,
      status_bayar: (m.status_bayar as 'Dicatat' | 'Dibayar') || 'Dicatat',
      created_by: String(m.created_by || ''),
      created_by_name: creator?.nama_lengkap,
      created_at: String(m.created_at || ''),
    };
  });

  const materialTrxList: MaterialTransaksi[] = rawMaterialTrx.map((t) => {
    const mat = materialMap.get(String(t.material_id));
    const creator = t.created_by ? profileMap.get(String(t.created_by)) : undefined;
    return {
      id: String(t.id),
      tanggal: String(t.tanggal || ''),
      material_id: String(t.material_id || ''),
      nama_material: mat?.nama_material || String(t.nama_material || 'Material'),
      satuan: mat?.satuan || (t.satuan ? String(t.satuan) : undefined),
      tipe: (t.tipe as MaterialTransaksi['tipe']) || 'PEMAKAIAN',
      qty: Number(t.qty || 0),
      harga_satuan: Number(t.harga_satuan || 0),
      total_nilai: Number(t.total_nilai || 0),
      proyek_jaringan: String(t.proyek_jaringan || ''),
      pembeli_supplier: String(t.pembeli_supplier || ''),
      rekening_id: t.rekening_id ? String(t.rekening_id) : undefined,
      keterangan: String(t.keterangan || ''),
      created_by: String(t.created_by || ''),
      created_by_name: creator?.nama_lengkap,
      created_at: String(t.created_at || ''),
    };
  });

  const servisList: ServisArmada[] = rawServis.map((s) => {
    const unit = armadaMap.get(String(s.armada_id));
    const creator = s.created_by ? profileMap.get(String(s.created_by)) : undefined;
    return {
      id: String(s.id),
      tanggal: String(s.tanggal || ''),
      armada_id: String(s.armada_id || ''),
      nama_unit: unit?.nama_unit || String(s.nama_unit || 'Unit Armada'),
      jenis_servis: String(s.jenis_servis || ''),
      bengkel_vendor: String(s.bengkel_vendor || ''),
      biaya: Number(s.biaya || 0),
      keterangan: String(s.keterangan || ''),
      foto_nota_url: s.foto_nota_url ? String(s.foto_nota_url) : undefined,
      rekening_id: s.rekening_id ? String(s.rekening_id) : undefined,
      created_by: String(s.created_by || ''),
      created_by_name: creator?.nama_lengkap,
      created_at: String(s.created_at || ''),
    };
  });

  const payrollList: Payroll[] = rawPayroll.map((p) => {
    const kar = karyawanMap.get(String(p.karyawan_id));
    return {
      id: String(p.id),
      bulan: Number(p.bulan || 1),
      tahun: Number(p.tahun || new Date().getFullYear()),
      karyawan_id: String(p.karyawan_id || ''),
      nama_karyawan: kar?.nama || String(p.nama_karyawan || 'Karyawan'),
      jabatan: kar?.jabatan || String(p.jabatan || ''),
      gaji_pokok: Number(p.gaji_pokok || 0),
      lembur: Number(p.lembur || 0),
      tunjangan: Number(p.tunjangan || 0),
      potongan: Number(p.potongan || 0),
      total_bersih: Number(p.total_bersih || 0),
      status: (p.status as Payroll['status']) || 'Draft',
      rekening_id: p.rekening_id ? String(p.rekening_id) : undefined,
      dibayar_at: p.dibayar_at ? String(p.dibayar_at) : undefined,
      created_by: String(p.created_by || ''),
      created_at: String(p.created_at || ''),
    };
  });

  const piutangList: Piutang[] = rawPiutang.map((p) => ({
    id: String(p.id),
    tanggal: String(p.tanggal || ''),
    nama_pihak: String(p.nama_pihak || ''),
    nomor_invoice: String(p.nomor_invoice || ''),
    proyek: String(p.proyek || ''),
    total_piutang: Number(p.total_piutang || 0),
    terbayar: Number(p.terbayar || 0),
    sisa_piutang: Number(p.sisa_piutang || 0),
    jatuh_tempo: String(p.jatuh_tempo || ''),
    status: (p.status as Piutang['status']) || 'Belum Lunas',
    keterangan: String(p.keterangan || ''),
    created_by: String(p.created_by || ''),
    created_at: String(p.created_at || ''),
  }));

  const auditLogsList: AuditLog[] = rawAuditLogs.map((a) => ({
    id: String(a.id),
    waktu: String(a.waktu || a.created_at || ''),
    user_id: String(a.user_id || ''),
    user_name: String(a.user_name || a.nama_user || 'Sistem'),
    user_role: normalizeRole(a.user_role || a.role_user),
    aksi: (a.aksi as AuditAction) || 'CREATE',
    modul: String(a.modul || ''),
    entitas_id: String(a.entitas_id || a.id || ''),
    ringkasan: String(a.ringkasan || a.detail || a.modul || ''),
    detail: a.detail ? String(a.detail) : undefined,
  }));

  const absensiConfigRow = rawPengaturanAbsensi[0];
  const pengaturanAbsensi: PengaturanAbsensi = absensiConfigRow
    ? {
        jam_masuk: String(absensiConfigRow.jam_masuk || absensiConfigRow.jam_masuk_normal || '08:00').slice(0, 5),
        toleransi_terlambat_menit: Number(absensiConfigRow.toleransi_terlambat_menit ?? 15),
        jam_pulang: String(absensiConfigRow.jam_pulang || absensiConfigRow.jam_pulang_normal || '17:00').slice(0, 5),
        nama_lokasi: String(absensiConfigRow.nama_lokasi || absensiConfigRow.nama || 'Kantor Pusat PT SMSI'),
        latitude: Number(absensiConfigRow.latitude ?? absensiConfigRow.lat ?? -6.178306),
        longitude: Number(absensiConfigRow.longitude ?? absensiConfigRow.lng ?? 106.631889),
        radius_meter: Number(absensiConfigRow.radius_meter ?? absensiConfigRow.radius ?? 150),
        updated_at: String(absensiConfigRow.updated_at || new Date().toISOString()),
        updated_by: absensiConfigRow.updated_by ? String(absensiConfigRow.updated_by) : undefined,
      }
    : DEFAULT_PENGATURAN_ABSENSI;

  const absensiList: AbsensiRecord[] = rawAbsensi.map((a) => {
    const kar = karyawanMap.get(String(a.karyawan_id));
    const usr = a.user_id ? profileMap.get(String(a.user_id)) : undefined;
    const rawStatusMasuk = a.status_masuk ? String(a.status_masuk) : undefined;
    const rawStatus = a.status ? String(a.status) : undefined;
    const normalizedStatus = (rawStatus ||
      (rawStatusMasuk === 'Tepat Waktu' ? 'Hadir' : rawStatusMasuk)) as
      | AbsensiRecord['status']
      | undefined;
    const normalizedStatusMasuk = (rawStatusMasuk ||
      (rawStatus === 'Hadir' ? 'Tepat Waktu' : rawStatus)) as
      | AbsensiRecord['status_masuk']
      | undefined;
    const lokasiMasuk = a.lokasi_masuk
      ? String(a.lokasi_masuk)
      : a.lokasi
        ? String(a.lokasi)
        : undefined;
    const lokasiPulang = a.lokasi_pulang ? String(a.lokasi_pulang) : undefined;
    return {
      id: String(a.id),
      tanggal: String(a.tanggal || ''),
      karyawan_id: String(a.karyawan_id || ''),
      user_id: a.user_id ? String(a.user_id) : undefined,
      nama_karyawan: kar?.nama || usr?.nama_lengkap || String(a.nama_karyawan || 'Karyawan'),
      divisi: kar?.divisi || (a.divisi ? String(a.divisi) : undefined),
      jam_masuk: a.jam_masuk ? String(a.jam_masuk) : undefined,
      jam_pulang: a.jam_pulang ? String(a.jam_pulang) : undefined,
      lat_masuk: a.lat_masuk !== null && a.lat_masuk !== undefined ? Number(a.lat_masuk) : undefined,
      lng_masuk: a.lng_masuk !== null && a.lng_masuk !== undefined ? Number(a.lng_masuk) : undefined,
      jarak_masuk_meter:
        a.jarak_masuk_meter !== null && a.jarak_masuk_meter !== undefined
          ? Number(a.jarak_masuk_meter)
          : undefined,
      lat_pulang:
        a.lat_pulang !== null && a.lat_pulang !== undefined ? Number(a.lat_pulang) : undefined,
      lng_pulang:
        a.lng_pulang !== null && a.lng_pulang !== undefined ? Number(a.lng_pulang) : undefined,
      jarak_pulang_meter:
        a.jarak_pulang_meter !== null && a.jarak_pulang_meter !== undefined
          ? Number(a.jarak_pulang_meter)
          : undefined,
      lokasi_masuk: lokasiMasuk,
      lokasi_pulang: lokasiPulang,
      lokasi: a.lokasi ? String(a.lokasi) : lokasiMasuk,
      mode_simulasi: Boolean(a.mode_simulasi),
      status: normalizedStatus,
      status_masuk: normalizedStatusMasuk,
      catatan: a.catatan ? String(a.catatan) : a.keterangan ? String(a.keterangan) : undefined,
      keterangan: a.keterangan ? String(a.keterangan) : undefined,
      created_at: String(a.created_at || ''),
    };
  });

  const kinerjaList: KinerjaKaryawan[] = (Array.isArray(rawKinerja) ? rawKinerja : [])
    .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
    .map((k) => ({
      karyawan_id: String(k.karyawan_id || ''),
      skor_produktivitas: Number(k.skor_produktivitas ?? k.skor_produktivitas_lapangan ?? 85),
      skor_k3_nota: Number(k.skor_k3_nota ?? k.skor_kepatuhan_k3_nota ?? 85),
      catatan_penilai:
        k.catatan_penilai || k.catatan_evaluasi
          ? String(k.catatan_penilai || k.catatan_evaluasi)
          : undefined,
      updated_at: String(k.updated_at || new Date().toISOString()),
      updated_by: k.updated_by ? String(k.updated_by) : undefined,
    }));

  // RBAC Scoping sesuai aturan bisnis 12 role
  const role = currentUser.role;
  const allowedModules = rolePermissions[role] || DEFAULT_ROLE_PERMISSIONS[role];
  const fullAccess = isFullAccessRole(role);
  const canView = (mod: OperationalModuleId) =>
    fullAccess || role === 'direktur_utama' || role === 'admin_kantor' || allowedModules.includes(mod);

  const pendingUserCount =
    role === 'admin_aplikasi' || role === 'admin_kantor'
      ? Array.from(profileMap.values()).filter((p) => p.status_akun === 'Pending').length
      : 0;

  const myKaryawanId =
    currentUser.karyawan_id ||
    karyawanList.find(
      (k) => k.nama.trim().toLowerCase() === currentUser.nama_lengkap.trim().toLowerCase()
    )?.id;

  const isEmployeeScopedOnly =
    role === 'karyawan_lapangan' &&
    !canView('dashboard') &&
    !canView('payroll');

  const canViewAllPerformance =
    fullAccess || role === 'manager_teknik' || role === 'direktur_keuangan' || role === 'staf_teknik' || canView('dashboard');

  // Seluruh dokumen cloud & tabel opsional sudah dimuat paralel pada gelombang utama di atas.

  if (rawTimLapangan.length > 0) {
    const existingMemberByKey = new Set<string>();
    for (const m of rotasiMandorState.anggota || []) {
      if (m.id) existingMemberByKey.add(`id:${m.id}`);
      if (m.email) existingMemberByKey.add(`email:${m.email.trim().toLowerCase()}`);
      if (m.nama) existingMemberByKey.add(`nama:${m.nama.trim().toLowerCase()}`);
    }
    const extraMembers: AnggotaTimMandor[] = [];
    for (const tl of rawTimLapangan) {
      const tlId = String(tl.id || '');
      const tlNama = String(tl.nama || tl.nama_lengkap || '').trim();
      const tlEmail = String(tl.email || '').trim();
      if (!tlNama && !tlEmail) continue;
      if (
        (tlId && existingMemberByKey.has(`id:${tlId}`)) ||
        (tlEmail && existingMemberByKey.has(`email:${tlEmail.toLowerCase()}`)) ||
        (tlNama && existingMemberByKey.has(`nama:${tlNama.toLowerCase()}`))
      ) {
        continue;
      }
      const normalRole = normalizeDailyFieldRole(tl.peran_normal || tl.role) || 'karyawan_lapangan';
      const todayRole = normalizeDailyFieldRole(tl.peran_hari_ini);
      extraMembers.push({
        id: tlId || `tl-${extraMembers.length + 1}`,
        nama: tlNama || tlEmail,
        email: tlEmail,
        keahlian: String(tl.keahlian || tl.jabatan || DAILY_FIELD_ROLE_LABELS[normalRole]),
        no_hp: String(tl.no_hp || '-'),
        profile_id: tl.profile_id ? String(tl.profile_id) : undefined,
        is_mandor_aktif: Boolean(tl.is_mandor_aktif) || todayRole === 'mandor',
        peran_normal: normalRole,
        peran_hari_ini: todayRole,
        tanggal_ditunjuk: tl.tanggal_ditunjuk ? String(tl.tanggal_ditunjuk).slice(0, 10) : undefined,
      });
    }
    if (extraMembers.length > 0) {
      rotasiMandorState.anggota = [...(rotasiMandorState.anggota || []), ...extraMembers];
    }
  }

  const mergedInventarisMap = new Map<string, InventarisFasilitas>();
  for (const item of inventarisFasilitasList) {
    mergedInventarisMap.set(item.id, item);
  }
  for (const g of rawGudangAlat) {
    const id = String(g.id || '');
    if (!id || mergedInventarisMap.has(id)) continue;
    const rawKondisi = String(g.kondisi || 'Baik');
    const kondisi: InventarisFasilitas['kondisi'] =
      rawKondisi === 'Perlu Perawatan' || rawKondisi === 'Rusak' ? rawKondisi : 'Baik';
    mergedInventarisMap.set(id, {
      id,
      kode_inventaris: String(g.kode_inventaris || g.kode || `FAS-${id.slice(0, 6).toUpperCase()}`),
      nama_item: String(g.nama_item || g.nama_alat || g.nama || 'Alat Gudang'),
      kategori: (String(g.kategori || 'Alat Kerja') as InventarisFasilitas['kategori']),
      lokasi: String(g.lokasi || g.lokasi_gudang || 'Gudang Utama'),
      jumlah: Math.max(0, Number(g.jumlah ?? g.qty ?? 1)),
      kondisi,
      jadwal_cek_berikutnya: String(g.jadwal_cek_berikutnya || new Date().toISOString().slice(0, 10)),
      terakhir_dicek: String(g.terakhir_dicek || new Date().toISOString().slice(0, 10)),
      catatan: String(g.catatan || ''),
      petugas: String(g.petugas || 'Gudang PT SMSI'),
      updated_at: String(g.updated_at || new Date().toISOString()),
    });
  }
  const finalInventarisList = Array.from(mergedInventarisMap.values());

  const persiapanMap = new Map<string, PersiapanKeberangkatan>();
  for (const pk of persiapanKeberangkatanDocs || []) {
    if (pk?.id) persiapanMap.set(pk.id, pk);
  }
  const mergedAlatDibawaMap = new Map<string, AlatDibawaLog>();
  for (const log of alatDibawaList) {
    mergedAlatDibawaMap.set(log.id, log);
  }
  for (const op of rawOperasionalLapangan) {
    const id = String(op.id || '');
    if (!id) continue;
    // Gabungkan laporan Persiapan Keberangkatan dari public.operasional_lapangan
    if (op.jenis_laporan === 'PERSIAPAN_KEBERANGKATAN') {
      if (!persiapanMap.has(id)) {
        const createdAtStr = String(op.created_at || new Date().toISOString());
        const parseArr = <TItem,>(val: unknown): TItem[] => {
          if (Array.isArray(val)) return val as TItem[];
          if (typeof val === 'string' && val.trim().startsWith('[')) {
            try {
              const p = JSON.parse(val);
              return Array.isArray(p) ? (p as TItem[]) : [];
            } catch {
              return [];
            }
          }
          return [];
        };
        persiapanMap.set(id, {
          id,
          tanggal: String(op.tanggal || createdAtStr.slice(0, 10)),
          waktu: String(op.waktu || `${createdAtStr.slice(11, 16)} WIB`),
          proyek_id: String(op.proyek_id || ''),
          nama_proyek: String(op.nama_proyek || 'Proyek PT SMSI'),
          pemberi_kerja: op.pemberi_kerja ? String(op.pemberi_kerja) : undefined,
          mandor_nama: String(op.mandor_nama || '-'),
          driver_nama: String(op.driver_nama || '-'),
          laden_nama: op.laden_nama ? String(op.laden_nama) : undefined,
          armada_id: op.armada_id ? String(op.armada_id) : undefined,
          nama_armada: String(op.nama_armada || '-'),
          karyawan_list: parseArr<string>(op.karyawan_list),
          material_list: parseArr<PersiapanKeberangkatanItem>(op.material_list),
          alat_list: parseArr<PersiapanKeberangkatanItem>(op.alat_list),
          catatan: String(op.catatan || ''),
          pelapor_nama: String(op.pelapor_nama || 'Laden Lapangan'),
          pelapor_role: normalizeRole(op.pelapor_role || 'laden'),
          created_at: createdAtStr,
        });
      }
      continue;
    }
    // Gabungkan laporan progres lapangan dari public.operasional_lapangan ke feed laporan_laden
    if (
      op.proyek_id &&
      (op.progres_persen !== undefined || op.catatan || op.jenis_laporan === 'PROGRES') &&
      !laporanLadenList.some((r) => r.id === id)
    ) {
      const createdAtStr = String(op.created_at || new Date().toISOString());
      laporanLadenList.unshift({
        id,
        tanggal: String(op.tanggal || createdAtStr.slice(0, 10)),
        waktu: String(op.waktu || `${createdAtStr.slice(11, 16)} WIB`),
        proyek_id: String(op.proyek_id),
        nama_proyek: String(op.nama_proyek || 'Pekerjaan PT SMSI'),
        sub_pekerjaan_id: String(op.sub_pekerjaan_id || 'umum'),
        nama_sub: String(op.nama_sub || 'Progres Pekerjaan'),
        progres_persen: Math.max(0, Math.min(100, Number(op.progres_persen || 0))),
        catatan: String(op.catatan || op.keterangan || ''),
        foto_url: op.foto_url ? String(op.foto_url) : undefined,
        pelapor_nama: String(op.pelapor_nama || op.nama_pelapor || 'Tim Lapangan'),
        pelapor_role: normalizeRole(op.pelapor_role || 'mandor'),
        created_at: createdAtStr,
      });
    }
    if (mergedAlatDibawaMap.has(id)) continue;
    const rawItems = Array.isArray(op.items)
      ? (op.items as AlatDibawaItem[])
      : op.nama_alat
        ? [
            {
              id: `${id}-item`,
              nama_alat: String(op.nama_alat),
              qty: Math.max(1, Number(op.qty || 1)),
              satuan: String(op.satuan || 'Unit'),
              kondisi_awal: (String(op.kondisi_awal || 'Baik') as AlatDibawaKondisi),
              kondisi_akhir: op.kondisi_akhir ? (String(op.kondisi_akhir) as AlatDibawaKondisi) : undefined,
            },
          ]
        : [];
    if (rawItems.length === 0) continue;
    const rawStatus = String(op.status || 'Menunggu Konfirmasi');
    const status: AlatDibawaStatus =
      rawStatus === 'Keluar di Lapangan' || rawStatus === 'Dikembalikan'
        ? rawStatus
        : 'Menunggu Konfirmasi';
    mergedAlatDibawaMap.set(id, {
      id,
      tanggal: String(op.tanggal || new Date().toISOString().slice(0, 10)),
      waktu: String(op.waktu || '08:00 WIB'),
      proyek_id: op.proyek_id ? String(op.proyek_id) : undefined,
      nama_proyek: String(op.nama_proyek || op.proyek || 'Proyek Lapangan'),
      armada_nama: String(op.armada_nama || '-'),
      mandor_nama: String(op.mandor_nama || '-'),
      pelapor_nama: String(op.pelapor_nama || 'Laden Lapangan'),
      pelapor_role: normalizeRole(op.pelapor_role || 'laden'),
      items: rawItems,
      status,
      catatan: String(op.catatan || ''),
      dikonfirmasi_oleh: op.dikonfirmasi_oleh ? String(op.dikonfirmasi_oleh) : undefined,
      dikonfirmasi_at: op.dikonfirmasi_at ? String(op.dikonfirmasi_at) : undefined,
      dikembalikan_oleh: op.dikembalikan_oleh ? String(op.dikembalikan_oleh) : undefined,
      dikembalikan_at: op.dikembalikan_at ? String(op.dikembalikan_at) : undefined,
      created_at: String(op.created_at || new Date().toISOString()),
      updated_at: String(op.updated_at || new Date().toISOString()),
    });
  }
  const finalAlatDibawaList = Array.from(mergedAlatDibawaMap.values());

  // Single Source of Truth: daftar unit armada 100% berasal dari tabel public.armada di Supabase.
  // Metadata opsional (doc:armada_meta) hanya memperkaya kolom tambahan pada unit yang masih ada di public.armada.
  const metaByKey = new Map<string, Armada>();
  for (const meta of armadaMetaUnits) {
    if (meta.id) metaByKey.set(meta.id, meta);
    if (meta.kode_unit) metaByKey.set(meta.kode_unit, meta);
  }
  const finalArmadaList: Armada[] = armadaList.map((dbUnit) => {
    const base =
      metaByKey.get(dbUnit.id) || (dbUnit.kode_unit ? metaByKey.get(dbUnit.kode_unit) : undefined);
    if (!base) return dbUnit;
    const baseTs = base.last_gps_update ? Date.parse(base.last_gps_update) || 0 : 0;
    const dbTs = dbUnit.last_gps_update ? Date.parse(dbUnit.last_gps_update) || 0 : 0;
    const preferDbGps =
      (dbUnit.lat != null && dbUnit.lng != null && dbTs >= baseTs) || dbTs > baseTs;
    return {
      ...dbUnit,
      kategori_armada: dbUnit.kategori_armada || base.kategori_armada,
      punya_crane: dbUnit.punya_crane ?? base.punya_crane,
      tgl_ganti_oli_mesin: dbUnit.tgl_ganti_oli_mesin || base.tgl_ganti_oli_mesin,
      tgl_ganti_oli_matic: dbUnit.tgl_ganti_oli_matic || base.tgl_ganti_oli_matic,
      tgl_ganti_oli_gardan: dbUnit.tgl_ganti_oli_gardan || base.tgl_ganti_oli_gardan,
      tgl_ganti_ban: dbUnit.tgl_ganti_ban || base.tgl_ganti_ban,
      kondisi_crane: dbUnit.kondisi_crane || base.kondisi_crane,
      catatan_driver: dbUnit.catatan_driver || base.catatan_driver,
      driver_aktif: dbUnit.driver_aktif || base.driver_aktif,
      updated_driver_at: dbUnit.updated_driver_at || base.updated_driver_at,
      lat: preferDbGps ? dbUnit.lat : base.lat ?? dbUnit.lat ?? null,
      lng: preferDbGps ? dbUnit.lng : base.lng ?? dbUnit.lng ?? null,
      kecepatan_kmh: preferDbGps
        ? dbUnit.kecepatan_kmh
        : base.kecepatan_kmh ?? dbUnit.kecepatan_kmh ?? null,
      status_gps: preferDbGps
        ? dbUnit.status_gps || base.status_gps
        : base.status_gps || dbUnit.status_gps,
      last_gps_update: preferDbGps
        ? dbUnit.last_gps_update || base.last_gps_update || null
        : base.last_gps_update || dbUnit.last_gps_update || null,
    };
  });

  // Gabungkan log pemakaian armada dari tabel public.log_pemakaian_armada & Cloud Doc
  const mergedLogPemakaianMap = new Map<string, LogPemakaianArmada>();
  for (const lg of storedLogPemakaian) {
    if (lg?.id) mergedLogPemakaianMap.set(lg.id, lg);
  }
  for (const row of rawLogPemakaian) {
    const id = String(row.id || '');
    if (!id || mergedLogPemakaianMap.has(id)) continue;
    const rawStatus = String(row.status || 'Sedang Dipakai');
    const status: LogPemakaianStatus = rawStatus === 'Selesai' ? 'Selesai' : 'Sedang Dipakai';
    const rowKode = String(row.kode_unit || row.code_unit || '');
    const armadaMatch = finalArmadaList.find(
      (u) => u.id === String(row.armada_id || '') || (rowKode !== '' && u.kode_unit === rowKode)
    );
    mergedLogPemakaianMap.set(id, {
      id,
      tanggal: String(row.tanggal || new Date().toISOString().slice(0, 10)).slice(0, 10),
      jam_mulai: String(row.jam_mulai || row.waktu_mulai || '08:00 WIB'),
      jam_selesai: row.jam_selesai ? String(row.jam_selesai) : undefined,
      driver_id: String(row.driver_id || ''),
      driver_nama: String(row.driver_nama || 'Driver PT SMSI'),
      armada_id: String(row.armada_id || armadaMatch?.id || ''),
      kode_unit: String(rowKode || armadaMatch?.kode_unit || '-'),
      nama_armada: String(row.nama_armada || armadaMatch?.nama_unit || 'Unit Armada'),
      plat_nomor: String(row.plat_nomor || armadaMatch?.plat_nomor || '-'),
      status,
      created_at: String(row.created_at || new Date().toISOString()),
      updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
    });
  }
  const finalLogPemakaian = Array.from(mergedLogPemakaianMap.values()).sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );

  // Gabungkan notifikasi tersimpan dengan kalkulasi otomatis H-7 & Crane
  const autoFleetAlerts = buildFleetAlerts(finalArmadaList);
  const notifikasiMap = new Map<string, NotifikasiSistem>();
  for (const alert of autoFleetAlerts) {
    notifikasiMap.set(alert.id, alert);
  }
  for (const n of storedNotifikasi) {
    if (!notifikasiMap.has(n.id)) {
      notifikasiMap.set(n.id, n);
    }
  }
  const finalNotifikasi = Array.from(notifikasiMap.values()).sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );

  // Susun daftar pekerja lapangan (Mandor, Laden, Driver, Karyawan Lapangan) untuk Panel Rotasi Harian
  const canViewAllWorkers =
    fullAccess ||
    role === 'admin_kantor' ||
    role === 'direktur_utama' ||
    role === 'staf_teknik' ||
    role === 'manager_teknik' ||
    role === 'mandor' ||
    role === 'driver' ||
    role === 'laden';
  const penugasanMap = rotasiMandorState.penugasan_harian || {};
  const pekerjaLapangan: FieldWorkerAssignment[] = [];
  const seenWorkerEmails = new Set<string>();
  const { tanggal: todayWib } = getWibNow();
  for (const prof of profileMap.values()) {
    if (prof.status_akun !== 'Aktif') continue;
    if (!isFieldWorkerRole(prof.role)) continue;
    if (!canViewAllWorkers && prof.id !== currentUser.id) continue;
    const emailKey = (prof.email || prof.id).trim().toLowerCase();
    seenWorkerEmails.add(emailKey);
    const assigned = penugasanMap[emailKey];
    const effectiveRole: DailyFieldRole =
      assigned && assigned.tanggal === todayWib
        ? assigned.peran_hari_ini
        : normalizeDailyFieldRole(prof.peran_hari_ini) || prof.role;
    pekerjaLapangan.push({
      key: emailKey,
      profile_id: prof.id,
      nama: prof.nama_lengkap,
      email: prof.email,
      keahlian: prof.jabatan || DAILY_FIELD_ROLE_LABELS[prof.role],
      base_role: prof.role,
      peran_hari_ini: effectiveRole,
      tanggal: assigned?.tanggal,
      updated_at: assigned?.updated_at,
      updated_by: assigned?.updated_by,
      source: assigned?.source,
    });
  }
  if (canViewAllWorkers) {
    for (const member of rotasiMandorState.anggota || []) {
      const emailKey = (member.email || member.nama).trim().toLowerCase();
      if (seenWorkerEmails.has(emailKey)) continue;
      seenWorkerEmails.add(emailKey);
      const assigned = penugasanMap[emailKey];
      const memberRole: DailyFieldRole =
        assigned && assigned.tanggal === todayWib
          ? assigned.peran_hari_ini
          : member.peran_hari_ini || (member.is_mandor_aktif ? 'mandor' : member.peran_normal);
      pekerjaLapangan.push({
        key: emailKey,
        profile_id: member.profile_id,
        anggota_id: member.id,
        nama: member.nama,
        email: member.email,
        keahlian: member.keahlian,
        no_hp: member.no_hp,
        base_role: member.peran_normal,
        peran_hari_ini: memberRole,
        tanggal: assigned?.tanggal || member.tanggal_ditunjuk,
        updated_at: assigned?.updated_at,
        updated_by: assigned?.updated_by,
        source: assigned?.source,
      });
    }
  }

  // Gabungkan feed real-time public.log_progres_pekerjaan & laporan_laden
  const proyekById = new Map(proyekList.map((p) => [p.id, p]));
  const mergedLogProgresMap = new Map<string, LogProgresPekerjaan>();
  for (const row of rawLogProgresPekerjaan) {
    const id = String(row.id || '');
    const proyekId = String(row.proyek_id || '');
    if (!id || !proyekId) continue;
    const createdAtStr = String(row.created_at || new Date().toISOString());
    const matchedProyek = proyekById.get(proyekId);
    const entry: LogProgresPekerjaan = {
      id,
      proyek_id: proyekId,
      kode_proyek: row.kode_proyek ? String(row.kode_proyek) : matchedProyek?.kode_proyek,
      nama_proyek: String(row.nama_proyek || matchedProyek?.nama_pelanggan || matchedProyek?.nama_proyek || 'Pekerjaan PT SMSI'),
      tanggal: String(row.tanggal || createdAtStr.slice(0, 10)).slice(0, 10),
      waktu: String(row.waktu || `${createdAtStr.slice(11, 16)} WIB`),
      progres_persen: Math.max(0, Math.min(100, Number(row.progres_persen ?? row.persentase ?? 0) || 0)),
      catatan: String(row.catatan || row.uraian || row.keterangan || ''),
      foto_url: row.foto_url ? String(row.foto_url) : undefined,
      mandor_nama: row.mandor_nama ? String(row.mandor_nama) : row.pelapor_nama ? String(row.pelapor_nama) : undefined,
      pelapor_nama: String(row.pelapor_nama || row.mandor_nama || 'Mandor Lapangan'),
      pelapor_role: normalizeRole(row.pelapor_role || 'mandor'),
      created_at: createdAtStr,
    };
    mergedLogProgresMap.set(id, entry);
    if (!laporanLadenList.some((r) => r.id === id)) {
      laporanLadenList.unshift({
        id,
        tanggal: entry.tanggal,
        waktu: entry.waktu,
        proyek_id: entry.proyek_id,
        nama_proyek: entry.nama_proyek,
        sub_pekerjaan_id: 'umum',
        nama_sub: matchedProyek?.jenis_pekerjaan || entry.nama_proyek,
        progres_persen: entry.progres_persen,
        catatan: entry.catatan,
        foto_url: entry.foto_url,
        pelapor_nama: entry.pelapor_nama,
        pelapor_role: entry.pelapor_role,
        created_at: entry.created_at,
      });
    }
  }
  for (const r of laporanLadenList) {
    if (!r?.id || !r.proyek_id || mergedLogProgresMap.has(r.id)) continue;
    const matchedProyek = proyekById.get(r.proyek_id);
    mergedLogProgresMap.set(r.id, {
      id: r.id,
      proyek_id: r.proyek_id,
      kode_proyek: matchedProyek?.kode_proyek,
      nama_proyek: r.nama_proyek,
      tanggal: r.tanggal,
      waktu: r.waktu,
      progres_persen: r.progres_persen,
      catatan: r.catatan,
      foto_url: r.foto_url,
      mandor_nama:
        r.pelapor_role === 'mandor'
          ? r.pelapor_nama
          : matchedProyek?.mandor_pelapor || matchedProyek?.mandor_ditugaskan || r.pelapor_nama,
      pelapor_nama: r.pelapor_nama,
      pelapor_role: r.pelapor_role,
      created_at: r.created_at,
    });
  }
  const finalLogProgresPekerjaan = Array.from(mergedLogProgresMap.values()).sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );
  laporanLadenList.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

  return {
    rekening: isEmployeeScopedOnly ? [] : rekeningList,
    arus_kas: canView('dashboard') || canView('arus_kas') ? arusKasList : [],
    kategori_pengeluaran: kategoriList,
    pengeluaran: isEmployeeScopedOnly ? [] : pengeluaranList,
    karyawan: isEmployeeScopedOnly
      ? karyawanList.filter((k) => k.id === myKaryawanId)
      : karyawanList,
    makan_bbm: isEmployeeScopedOnly
      ? makanBbmList.filter((m) => m.karyawan_id === myKaryawanId)
      : makanBbmList,
    material: isEmployeeScopedOnly ? [] : materialList,
    material_transaksi: isEmployeeScopedOnly ? [] : materialTrxList,
    armada: finalArmadaList,
    servis_armada: isEmployeeScopedOnly ? [] : servisList,
    payroll:
      canView('payroll') &&
      (fullAccess ||
        role === 'direktur_utama' ||
        role === 'direktur_keuangan' ||
        role === 'admin_kantor')
        ? payrollList
        : myKaryawanId
          ? payrollList.filter((p) => p.karyawan_id === myKaryawanId)
          : [],
    piutang: canView('dashboard') || canView('piutang') ? piutangList : [],
    audit_logs:
      canView('dashboard') || fullAccess
        ? auditLogsList
        : auditLogsList.filter((a) => a.user_id === currentUser.id),
    pengaturan_absensi: pengaturanAbsensi,
    absensi: canViewAllPerformance
      ? absensiList
      : absensiList.filter(
          (a) =>
            (Boolean(a.user_id) && a.user_id === currentUser.id) ||
            (Boolean(myKaryawanId) && a.karyawan_id === myKaryawanId)
        ),
    kinerja_karyawan: canViewAllPerformance
      ? kinerjaList
      : myKaryawanId
        ? kinerjaList.filter((k) => k.karyawan_id === myKaryawanId)
        : [],
    role_permissions: rolePermissions,
    pending_user_count: pendingUserCount,
    proyek: proyekList,
    completed_jobs_archive: completedJobsArchive,
    pengajuan_alat: pengajuanAlatList,
    inventaris_fasilitas: finalInventarisList,
    rotasi_mandor: rotasiMandorState,
    laporan_laden: laporanLadenList,
    log_progres_pekerjaan: finalLogProgresPekerjaan,
    manifest_keberangkatan: manifestKeberangkatanList,
    persiapan_keberangkatan: Array.from(persiapanMap.values()).sort((a, b) =>
      (b.created_at || '').localeCompare(a.created_at || '')
    ),
    alat_dibawa: finalAlatDibawaList,
    log_pemakaian_armada: finalLogPemakaian,
    notifikasi: finalNotifikasi,
    pekerja_lapangan: pekerjaLapangan,
  };
}

export async function handleSupabaseRequest<T>(
  url: string,
  options?: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    token?: string;
    body?: unknown;
  }
): Promise<T> {
  const sb = getSb();
  const method = (options?.method || 'GET').toUpperCase();
  const body = (options?.body || {}) as Record<string, unknown>;

  // 1. DEMO QUICK-LOGIN -> Ambil dari public.profiles Supabase (timeout 10000ms) dengan fallback instan anti-gagal
  if (url === '/api/auth/demo' && method === 'POST') {
    const role = body.role as UserRole;
    if (!role || !VALID_ROLES.includes(role)) {
      throw new Error('Peran demo tidak valid.');
    }
    const requestedDailyRole = body.peran_hari_ini as DailyFieldRole | undefined;
    let profiles: Record<string, unknown>[] = [];
    let profileFetchSucceeded = false;

    const [profilesResult, rolePermissions] = await Promise.all([
      withTimeout(fetchOrderedProfiles(), 10000, 'daftar profil akun demo')
        .then((rows) => {
          profileFetchSucceeded = true;
          return rows;
        })
        .catch(() => [] as Record<string, unknown>[]),
      withTimeout(
        fetchRolePermissionsFromSupabase(),
        10000,
        'hak akses peran'
      ).catch(() => structuredClone(DEFAULT_ROLE_PERMISSIONS)),
    ]);
    profiles = profilesResult;

    const mappedProfiles = profiles.map(mapProfileRow);
    const hintEmail = DEMO_EMAIL_HINTS[role] || '';
    const matched =
      mappedProfiles.find((p) => p.role === role && p.status_akun === 'Aktif') ||
      mappedProfiles.find((p) => p.role === role) ||
      (hintEmail
        ? mappedProfiles.find((p) => p.email.toLowerCase() === hintEmail.toLowerCase())
        : undefined);

    // Jika query DB berhasil & menemukan profil dengan status non-aktif, tetap hormati statusnya.
    // Jika DB timeout / offline sementara / belum ada baris, langsung masuk memakai profil bawaan role demo.
    if (profileFetchSucceeded && matched && matched.status_akun !== 'Aktif') {
      throw new Error(
        `Akun ${matched.nama_lengkap} berstatus ${matched.status_akun}. Aktifkan melalui Admin Aplikasi terlebih dahulu.`
      );
    }

    const baseUser: UserProfile = matched || buildDefaultDemoProfile(role, requestedDailyRole);

    const enforcedUser: UserProfile =
      role === 'admin_kantor'
        ? {
            ...baseUser,
            role: 'admin_kantor',
            peran_hari_ini: 'admin_kantor',
            jabatan: baseUser.jabatan || ROLE_LABELS.admin_kantor,
          }
        : {
            ...baseUser,
            role,
            peran_hari_ini:
              role === 'driver' ||
              role === 'mandor' ||
              role === 'laden' ||
              role === 'karyawan_lapangan'
                ? requestedDailyRole || baseUser.peran_hari_ini || (role as DailyFieldRole)
                : undefined,
          };
    const token = makeSupabaseToken(enforcedUser);
    rememberActiveUser(enforcedUser, token);
    void insertAuditLog(
      enforcedUser,
      'LOGIN',
      'Autentikasi',
      enforcedUser.id,
      `${enforcedUser.nama_lengkap} (${ROLE_LABELS[enforcedUser.role]}) masuk melalui Demo Quick-Login${
        matched ? '' : ' (fallback profil bawaan)'
      }`
    );
    return {
      token,
      user: toSafeClientUser(enforcedUser),
      role_permissions: rolePermissions,
    } as T;
  }

  // 2. LOGIN MANUAL -> Supabase Auth + profiles (tanpa auto-seed dummy)
  if (url === '/api/auth/login' && method === 'POST') {
    const cleanInput = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    if (!cleanInput || !pass) {
      throw new Error('Username/Email dan password wajib diisi.');
    }

    const [profiles, rolePermissions] = await Promise.all([
      withTimeout(fetchOrderedProfiles(), 2000, 'daftar profil login'),
      withTimeout(
        fetchRolePermissionsFromSupabase(),
        1800,
        'hak akses peran'
      ).catch(() => structuredClone(DEFAULT_ROLE_PERMISSIONS)),
    ]);
    const mappedProfiles = profiles.map(mapProfileRow);
    const matchedProfile = mappedProfiles.find(
      (p) =>
        p.email.toLowerCase() === cleanInput ||
        (!cleanInput.includes('@') && p.email.toLowerCase().split('@')[0] === cleanInput)
    );

    const authEmail = matchedProfile?.email || (cleanInput.includes('@') ? cleanInput : `${cleanInput}@ptsmsi.co.id`);

    // Jika profil di public.profiles memiliki password_plain (dikelola Admin Aplikasi):
    // - Jika cocok, izinkan login langsung.
    // - Jika tidak cocok dan bukan default kolom SQL ('Smsi2026!'), tolak langsung agar perubahan password oleh Admin langsung mengunci password lama.
    if (matchedProfile?.password_plain) {
      if (matchedProfile.password_plain === pass) {
        if (matchedProfile.status_akun === 'Pending') {
          throw new Error('Pendaftaran akun Anda masih menunggu persetujuan Admin Aplikasi.');
        }
        if (matchedProfile.status_akun === 'Ditolak') {
          throw new Error('Pendaftaran akun Anda ditolak oleh Admin Aplikasi.');
        }
        if (matchedProfile.status_akun !== 'Aktif') {
          throw new Error('Akun Anda sedang dinonaktifkan oleh Admin Aplikasi.');
        }
        const token = makeSupabaseToken(matchedProfile);
        rememberActiveUser(matchedProfile, token);
        void insertAuditLog(
          matchedProfile,
          'LOGIN',
          'Autentikasi',
          matchedProfile.id,
          `${matchedProfile.nama_lengkap} (${ROLE_LABELS[matchedProfile.role]}) masuk ke sistem`
        );
        return {
          token,
          user: toSafeClientUser(matchedProfile),
          role_permissions: rolePermissions,
        } as T;
      }

      if (matchedProfile.password_plain !== 'Smsi2026!') {
        throw new Error('Username/Email atau password salah.');
      }
    }

    // Autentikasi via Supabase Auth jika password_plain tidak tersimpan
    if (authEmail.includes('@')) {
      const { data: authData, error: authErr } = await withTimeout(
        sb.auth.signInWithPassword({
          email: authEmail,
          password: pass,
        }),
        2000,
        'autentikasi Supabase'
      );
      if (!authErr && authData.user) {
        const { data: dbProf } = await withTimeout(
          sb.from('profiles').select('*').eq('id', authData.user.id).maybeSingle(),
          1500,
          'profil pengguna'
        ).catch(() => ({ data: null }));

        const resolvedProfile: UserProfile = dbProf
          ? mapProfileRow(dbProf as Record<string, unknown>)
          : matchedProfile || {
              id: authData.user.id,
              email: authData.user.email || authEmail,
              nama_lengkap:
                (authData.user.user_metadata?.nama_lengkap as string) ||
                authEmail.split('@')[0] ||
                'Pengguna PT SMSI',
              role: normalizeRole(authData.user.user_metadata?.role),
              jabatan: (authData.user.user_metadata?.jabatan as string) || 'Staf Operasional',
              status_akun: 'Aktif',
              created_at: authData.user.created_at || new Date().toISOString(),
            };

        if (resolvedProfile.status_akun === 'Pending') {
          throw new Error('Pendaftaran akun Anda masih menunggu persetujuan Admin Aplikasi.');
        }
        if (resolvedProfile.status_akun === 'Ditolak') {
          throw new Error('Pendaftaran akun Anda ditolak oleh Admin Aplikasi.');
        }
        if (resolvedProfile.status_akun !== 'Aktif') {
          throw new Error('Akun Anda sedang dinonaktifkan oleh Admin Aplikasi.');
        }

        const token = makeSupabaseToken(resolvedProfile, authData.session?.access_token);
        rememberActiveUser(resolvedProfile, token);
        void insertAuditLog(
          resolvedProfile,
          'LOGIN',
          'Autentikasi',
          resolvedProfile.id,
          `${resolvedProfile.nama_lengkap} (${ROLE_LABELS[resolvedProfile.role]}) masuk ke sistem`
        );
        return {
          token,
          user: toSafeClientUser(resolvedProfile),
          role_permissions: rolePermissions,
        } as T;
      }
    }

    throw new Error('Username/Email atau password salah.');
  }

  // 3. SELF-REGISTRATION -> Supabase Auth + profiles (status Pending)
  if (url === '/api/auth/register' && method === 'POST') {
    const cleanName = String(body.nama_lengkap || '').trim();
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    const cleanJabatan = String(body.jabatan_diajukan || '').trim();

    if (!cleanName || !cleanEmail || !cleanJabatan || pass.length < 6) {
      throw new Error('Nama lengkap, email valid, jabatan, dan password (min. 6 karakter) wajib diisi.');
    }

    const existing = await safeSelectAll(['profiles']);
    if (existing.some((p) => String(p.email || '').toLowerCase() === cleanEmail)) {
      throw new Error('Email / Username tersebut sudah terdaftar di sistem.');
    }

    const userId = newUuid();

    await safeUpsertRow(['profiles'], {
      id: userId,
      email: cleanEmail,
      nama_lengkap: cleanName,
      role: 'karyawan_lapangan',
      jabatan: cleanJabatan,
      jabatan_diajukan: cleanJabatan,
      status_akun: 'Pending',
      password_plain: pass,
      izin_modul: ['dashboard_karyawan'],
      created_at: new Date().toISOString(),
    });

    await insertAuditLog(
      { id: userId, nama_lengkap: cleanName, role: 'karyawan_lapangan' },
      'CREATE',
      'Pendaftaran Mandiri',
      userId,
      `Pendaftaran akun baru dari ${cleanName} (${cleanJabatan}) — Menunggu persetujuan Admin Kantor`
    );

    return {
      message:
        'Pendaftaran berhasil dikirim ke cloud Supabase. Akun Anda menunggu persetujuan & aktivasi dari Admin Aplikasi.',
    } as T;
  }

  // 4. GET /api/data -> Single Source of Truth Supabase (mendukung ?scope=priority&module=<id>)
  if ((url === '/api/data' || url.startsWith('/api/data?')) && method === 'GET') {
    const queryStr = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
    const params = new URLSearchParams(queryStr);
    const scope = params.get('scope');
    const modParam = params.get('module') as ModuleId | null;
    const currentUser = await resolveCurrentUser(options?.token);
    const dataset = await fetchFullDatasetForUser(
      currentUser,
      scope === 'priority' && modParam
        ? { priorityOnly: true, moduleId: modParam }
        : undefined
    );
    return dataset as T;
  }

  // Endpoints terautentikasi berikutnya butuh currentUser
  const currentUser = await resolveCurrentUser(options?.token);

  // 5. KELOLA PENGGUNA (profiles) & RBAC -> 100% langsung ke public.profiles Supabase
  if (url === '/api/users' && method === 'GET') {
    await ensureSeededFieldStaffProfiles(false);
    const [rawProfiles, rolePermissions] = await Promise.all([
      fetchOrderedProfiles(),
      fetchRolePermissionsFromSupabase(),
    ]);
    return {
      users: rawProfiles.map(mapProfileRow),
      role_permissions: rolePermissions,
    } as T;
  }

  if (url === '/api/users/seed-field-staff' && method === 'POST') {
    const insertedCount = await ensureSeededFieldStaffProfiles(true);
    const rawProfiles = await fetchOrderedProfiles();
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Kelola Pengguna & RBAC',
      'seed-30-karyawan',
      `Sinkron ${PT_SMSI_FIELD_STAFF_NAMES.length} akun karyawan lapangan PT SMSI (${insertedCount} baru ditambahkan)`
    );
    return {
      insertedCount,
      totalCatalog: PT_SMSI_FIELD_STAFF_NAMES.length,
      users: rawProfiles.map(mapProfileRow),
    } as T;
  }

  if (url === '/api/users' && method === 'POST') {
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    const role = VALID_ROLES.includes(body.role as UserRole)
      ? (body.role as UserRole)
      : normalizeRole(body.role);
    const cleanName = String(body.nama_lengkap || '').trim() || cleanEmail;
    const cleanJabatan = String(body.jabatan || '').trim() || ROLE_LABELS[role];
    const statusAkun = body.status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif';

    if (!cleanEmail || cleanEmail.length < 3 || /\s/.test(cleanEmail)) {
      throw new Error('Username / Email minimal 3 karakter tanpa spasi.');
    }
    if (!pass || pass.length < 4) {
      throw new Error('Password minimal 4 karakter.');
    }

    const existing = await safeSelectAll(['profiles']);
    if (existing.some((p) => String(p.email || '').toLowerCase() === cleanEmail)) {
      throw new Error('Username / Email sudah terdaftar.');
    }

    const userId = newUuid();

    const saved = await safeInsertRow(['profiles'], {
      id: userId,
      email: cleanEmail,
      nama_lengkap: cleanName,
      role,
      jabatan: cleanJabatan,
      peran_hari_ini: role === 'admin_kantor' ? 'admin_kantor' : null,
      status_akun: statusAkun,
      password_plain: pass,
      izin_modul: ['all'],
      created_at: new Date().toISOString(),
    });

    const mapped = mapProfileRow(saved);
    if (role === 'karyawan_lapangan' || role === 'laden' || role === 'driver') {
      await ensureSupabaseLinkedKaryawan(mapped);
    }

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Kelola Pengguna & RBAC',
      mapped.id,
      `Tambah pengguna ${mapped.nama_lengkap} (${ROLE_LABELS[mapped.role]} · ${mapped.status_akun})`
    );
    return { user: mapped } as T;
  }

  if (url.startsWith('/api/users/') && method === 'PATCH') {
    const targetId = url.replace('/api/users/', '');
    const { data: existingRow, error: fetchErr } = await sb
      .from('profiles')
      .select('*')
      .eq('id', targetId)
      .maybeSingle();
    if (fetchErr || !existingRow) {
      throw new Error('Pengguna tidak ditemukan di Supabase.');
    }

    const target = mapProfileRow(existingRow as Record<string, unknown>);
    const updates: Record<string, unknown> = {};

    if (body.action === 'APPROVE') {
      if (body.role && VALID_ROLES.includes(body.role as UserRole)) {
        updates.role = body.role;
        updates.peran_hari_ini = body.role === 'admin_kantor' ? 'admin_kantor' : null;
      }
      if (body.jabatan) {
        updates.jabatan = String(body.jabatan).trim();
      }
      updates.status_akun = 'Aktif';
    } else if (body.action === 'REJECT') {
      updates.status_akun = 'Ditolak';
    } else {
      if (body.email !== undefined) {
        const cleanEmail = String(body.email).trim().toLowerCase();
        if (!cleanEmail || cleanEmail.length < 3 || /\s/.test(cleanEmail)) {
          throw new Error('Username / Email minimal 3 karakter tanpa spasi.');
        }
        updates.email = cleanEmail;
      }
      if (body.nama_lengkap) updates.nama_lengkap = String(body.nama_lengkap).trim();
      if (body.jabatan) updates.jabatan = String(body.jabatan).trim();
      if (body.role && VALID_ROLES.includes(body.role as UserRole)) {
        updates.role = body.role;
        if (body.role === 'admin_kantor') {
          updates.peran_hari_ini = 'admin_kantor';
        } else if (target.peran_hari_ini === 'admin_kantor') {
          updates.peran_hari_ini = null;
        }
      }
      if (body.status_akun === 'Aktif' || body.status_akun === 'Nonaktif') {
        if (target.id === currentUser.id && body.status_akun === 'Nonaktif') {
          throw new Error('Tidak dapat menonaktifkan akun Admin Aplikasi yang sedang aktif login.');
        }
        updates.status_akun = body.status_akun;
      }
      if (body.password !== undefined && String(body.password).length > 0) {
        if (String(body.password).length < 4) {
          throw new Error('Password baru minimal 4 karakter.');
        }
        updates.password_plain = String(body.password);
      }
    }

    const updatedRow = await safeUpdateRow(['profiles'], 'id', targetId, updates);
    const updatedProfile = mapProfileRow(updatedRow);
    sessionUserCache.set(updatedProfile.id, updatedProfile);
    if (
      updatedProfile.role === 'karyawan_lapangan' ||
      updatedProfile.role === 'laden' ||
      updatedProfile.role === 'driver'
    ) {
      await ensureSupabaseLinkedKaryawan(updatedProfile);
    }

    await insertAuditLog(
      currentUser,
      body.action === 'APPROVE' ? 'APPROVE' : body.action === 'REJECT' ? 'REJECT' : 'UPDATE',
      'Kelola Pengguna & RBAC',
      updatedProfile.id,
      `Perbarui akun ${updatedProfile.nama_lengkap} (${ROLE_LABELS[updatedProfile.role]} · ${updatedProfile.status_akun})`
    );
    return { user: updatedProfile } as T;
  }

  if (url.startsWith('/api/users/') && method === 'DELETE') {
    const targetId = url.replace('/api/users/', '');
    if (targetId === currentUser.id) {
      throw new Error('Tidak dapat menghapus akun Admin Aplikasi yang sedang aktif login.');
    }
    const { data: targetRow } = await sb.from('profiles').select('*').eq('id', targetId).maybeSingle();
    let { error } = await sb.from('profiles').delete().eq('id', targetId);
    if (error?.code === '23503') {
      const nullableRefs: Array<{ table: string; column: string }> = [
        { table: 'audit_logs', column: 'user_id' },
        { table: 'absensi', column: 'user_id' },
        { table: 'arus_kas', column: 'created_by' },
        { table: 'pengeluaran', column: 'created_by' },
        { table: 'pengeluaran', column: 'approved_by' },
        { table: 'makan_bbm', column: 'created_by' },
        { table: 'material_transaksi', column: 'created_by' },
        { table: 'servis_armada', column: 'created_by' },
        { table: 'perawatan_armada', column: 'created_by' },
        { table: 'payroll', column: 'created_by' },
        { table: 'piutang', column: 'created_by' },
      ];
      for (const ref of nullableRefs) {
        await sb.from(ref.table).update({ [ref.column]: null }).eq(ref.column, targetId);
      }
      const retryRes = await sb.from('profiles').delete().eq('id', targetId);
      error = retryRes.error;
    }
    if (error) {
      throw new Error(`Gagal menghapus pengguna: ${error.message}`);
    }
    sessionUserCache.delete(targetId);
    await insertAuditLog(
      currentUser,
      'DELETE',
      'Kelola Pengguna & RBAC',
      targetId,
      `Hapus akun pengguna ${String(targetRow?.nama_lengkap || targetId)}`
    );
    return { deletedId: targetId } as T;
  }

  if (url === '/api/rbac' && method === 'PUT') {
    const next = sanitizeRbac(body.role_permissions as Partial<Record<UserRole, ModuleId[]>>);
    const nowIso = new Date().toISOString();

    let savedRbac = false;
    let lastRbacError: string | null = null;

    for (const tableName of ['rbac_settings', 'role_permissions']) {
      const { error: checkErr } = await sb.from(tableName).select('*', { head: true, count: 'exact' }).limit(1);
      if (checkErr && isMissingTableError(checkErr)) continue;

      // Coba simpan sebagai baris tunggal JSON terlebih dahulu
      const { error: upsertErr } = await sb
        .from(tableName)
        .upsert({ id: 'default', permissions: next, updated_at: nowIso }, { onConflict: 'id' });

      if (!upsertErr) {
        savedRbac = true;
        break;
      }

      const missingCol = extractMissingColumn(upsertErr);
      if (missingCol === 'permissions') {
        const { error: altErr } = await sb
          .from(tableName)
          .upsert({ id: 'default', role_permissions: next, updated_at: nowIso }, { onConflict: 'id' });
        if (!altErr) {
          savedRbac = true;
          break;
        }
        lastRbacError = altErr.message;
      } else {
        lastRbacError = upsertErr.message;
      }
    }

    if (!savedRbac && lastRbacError) {
      throw new Error(`Gagal menyimpan matriks RBAC ke Supabase: ${lastRbacError}`);
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Matriks RBAC',
      'rbac-config',
      'Menyimpan pembaruan matriks hak akses RBAC untuk seluruh peran operasional',
      JSON.stringify(next)
    );
    return { role_permissions: next } as T;
  }

  // 6. UPLOAD FOTO NOTA / PROFIL
  if (url === '/api/upload' && method === 'POST') {
    const dataUrl = String(body.dataUrl || '');
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      throw new Error('Format gambar harus PNG, JPG, atau WEBP.');
    }
    const mimeExt = match[1] === 'jpeg' ? 'jpg' : match[1];
    try {
      const binaryStr = atob(match[2]);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i += 1) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const filePath = `nota-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${mimeExt}`;
      const { error: uploadErr } = await sb.storage
        .from('uploads')
        .upload(filePath, bytes, { contentType: `image/${match[1]}`, upsert: true });

      if (!uploadErr) {
        const { data: pubData } = sb.storage.from('uploads').getPublicUrl(filePath);
        if (pubData?.publicUrl) {
          return { url: pubData.publicUrl } as T;
        }
      }
    } catch {
      // Fallback aman ke dataUrl langsung agar tersimpan di kolom foto_nota_url
    }
    return { url: dataUrl } as T;
  }

  // 7. MODUL 2: REKENING & ARUS KAS
  if (url === '/api/rekening' && method === 'POST') {
    const cleanBank = String(body.nama_bank || body.nama_rekening || '').trim();
    const cleanNo = String(body.nomor_rekening || '').trim();
    const initialBal = Number(body.saldo_awal || 0);
    if (!cleanBank || !cleanNo || !Number.isFinite(initialBal) || initialBal < 0) {
      throw new Error('Data rekening tidak lengkap atau saldo awal negatif.');
    }
    const saved = await safeInsertRow(['rekening'], {
      id: newUuid(),
      nama_bank: cleanBank,
      nama_rekening: cleanBank,
      nomor_rekening: cleanNo,
      jenis: cleanBank.toLowerCase().includes('kas') ? 'Kas Tunai' : 'Bank',
      saldo_awal: initialBal,
      saldo_berjalan: initialBal,
      created_at: new Date().toISOString(),
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Arus Kas',
      String(saved.id),
      `Tambah rekening ${cleanBank} (${cleanNo})`
    );
    return {
      ...saved,
      nama_bank: String(saved.nama_bank || saved.nama_rekening || cleanBank),
      saldo_awal: Number(saved.saldo_awal || 0),
      saldo_berjalan: Number(saved.saldo_berjalan || 0),
    } as T;
  }

  if (url === '/api/arus-kas' && method === 'POST') {
    const rekeningId = String(body.rekening_id || '');
    const tipe = body.tipe as 'MASUK' | 'KELUAR';
    const kategori = String(body.kategori || '').trim();
    const nominal = Number(body.nominal || 0);
    if (!rekeningId || (tipe !== 'MASUK' && tipe !== 'KELUAR') || !kategori || nominal <= 0) {
      throw new Error('Input arus kas tidak lengkap.');
    }
    const trx = await recordSupabaseCashFlow({
      tanggal: String(body.tanggal || new Date().toISOString().slice(0, 10)),
      rekening_id: rekeningId,
      tipe,
      kategori,
      nominal,
      keterangan: String(body.keterangan || '').trim(),
      referensi_modul: 'Manual',
      user: currentUser,
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Arus Kas',
      trx.id,
      `Catat kas ${trx.tipe} ${trx.kategori} sebesar Rp ${trx.nominal.toLocaleString('id-ID')}`
    );
    return trx as T;
  }

  // 7B. IMPORT SPREADSHEET EXCEL/CSV PUSAT -> BULK BATCH UPSERT PARALEL (< 1 DETIK)
  if (url === '/api/import/excel' && method === 'POST') {
    const allowedImportRoles: UserRole[] = [
      'admin_aplikasi',
      'admin_kantor',
      'direktur_keuangan',
    ];
    if (!allowedImportRoles.includes(currentUser.role)) {
      throw new Error(
        'Akses ditolak. Fitur Import Spreadsheet Excel hanya tersedia untuk Admin Aplikasi, Admin Kantor, dan Direktur Keuangan.'
      );
    }

    const payload = body as unknown as ParsedSmsiWorkbook;
    if (!payload || typeof payload !== 'object') {
      throw new Error('Data hasil pembacaan spreadsheet tidak valid.');
    }

    const nowIso = new Date().toISOString();
    const bulan = Number(payload.bulan || new Date().getMonth() + 1);
    const tahun = Number(payload.tahun || new Date().getFullYear());
    const defaultDate = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
    const createdByUuid = toNullableUuid(currentUser.id);

    // 1. Ambil seluruh tabel referensi sekaligus secara paralel (1 round-trip)
    const [
      rekRes,
      matRes,
      matJarRes,
      armadaRes,
      metaArmadaRes,
      karyawanRes,
      profilesRes,
    ] = await Promise.allSettled([
      safeSelectAll(['rekening']),
      safeSelectOptionalTable('material'),
      safeSelectOptionalTable('material_jaringan'),
      safeSelectAll(['armada']),
      loadCloudDoc<Armada[]>('armada_meta', () => []),
      safeSelectAll(['karyawan']),
      safeSelectAll(['profiles']),
    ]);

    const existingRekening = rekRes.status === 'fulfilled' ? rekRes.value : [];
    const existingMatPrimary = matRes.status === 'fulfilled' ? matRes.value : [];
    const existingMatJaringan = matJarRes.status === 'fulfilled' ? matJarRes.value : [];
    const dbArmadaRows = armadaRes.status === 'fulfilled' ? armadaRes.value : [];
    const metaArmadaRows = metaArmadaRes.status === 'fulfilled' ? metaArmadaRes.value : [];
    const existingKaryawan = karyawanRes.status === 'fulfilled' ? karyawanRes.value : [];
    const existingProfiles = profilesRes.status === 'fulfilled' ? profilesRes.value : [];

    // 2. Kumpulkan seluruh array batch per tabel di memori (0 await)
    const rekIdByKey = new Map<CanonicalRekeningKey, string>();
    const existingRekById = new Map<string, Record<string, unknown>>();
    for (const r of existingRekening) {
      if (r.id) existingRekById.set(String(r.id), r);
      const matchedKey =
        matchCanonicalRekeningKey(String(r.nomor_rekening || '')) ||
        matchCanonicalRekeningKey(String(r.nama_bank || r.nama_rekening || ''));
      if (matchedKey && !rekIdByKey.has(matchedKey)) {
        rekIdByKey.set(matchedKey, String(r.id));
      }
    }

    const parsedRekMap = new Map(
      (payload.rekeningBalances || []).map((r) => [r.key, r])
    );
    const hasParsedPositiveBalance = Array.from(parsedRekMap.values()).some(
      (r) => Number(r.saldo_berjalan || 0) > 0
    );

    const rekeningBatch: Record<string, unknown>[] = [];
    for (const spec of PT_SMSI_CANONICAL_REKENING) {
      const existingId = rekIdByKey.get(spec.key);
      const parsedBal = parsedRekMap.get(spec.key);
      const saldoBerjalan = Number(parsedBal?.saldo_berjalan || 0);
      const saldoAwal = Number(parsedBal?.saldo_awal || saldoBerjalan || 0);

      if (existingId) {
        if (hasParsedPositiveBalance && parsedBal && saldoBerjalan > 0) {
          const prevRow = existingRekById.get(existingId);
          rekeningBatch.push({
            id: existingId,
            nama_bank: spec.nama_bank,
            nama_rekening: spec.nama_bank,
            nomor_rekening: spec.nomor_rekening,
            jenis: spec.jenis,
            saldo_awal: saldoAwal,
            saldo_berjalan: saldoBerjalan,
            created_at: String(prevRow?.created_at || nowIso),
          });
        }
      } else {
        const newRekId = toDeterministicUuid(`pt-smsi-rek-${spec.key}`);
        rekIdByKey.set(spec.key, newRekId);
        rekeningBatch.push({
          id: newRekId,
          nama_bank: spec.nama_bank,
          nama_rekening: spec.nama_bank,
          nomor_rekening: spec.nomor_rekening,
          jenis: spec.jenis,
          saldo_awal: saldoAwal,
          saldo_berjalan: saldoBerjalan,
          created_at: nowIso,
        });
      }
    }

    const defaultRekId =
      rekIdByKey.get('bni_direct') ||
      Array.from(rekIdByKey.values())[0] ||
      toDeterministicUuid('pt-smsi-rek-bni_direct');

    // Batch Arus Kas (Saldo Awal + Pemasukan)
    const arusKasBatch: Record<string, unknown>[] = [];
    for (const spec of PT_SMSI_CANONICAL_REKENING) {
      const parsedBal = parsedRekMap.get(spec.key);
      const saldoAwal = Number(parsedBal?.saldo_awal || 0);
      if (saldoAwal > 0) {
        const rekId = rekIdByKey.get(spec.key) || defaultRekId;
        arusKasBatch.push({
          id: toDeterministicUuid(`imp-sa-${tahun}-${bulan}-${spec.key}`),
          tanggal: defaultDate,
          rekening_id: rekId,
          tipe: 'MASUK',
          kategori: 'Saldo Awal Rekening',
          nominal: saldoAwal,
          keterangan: `Saldo Awal ${spec.nama_bank} (${spec.nomor_rekening})`,
          referensi_modul: 'Import Excel',
          created_by: createdByUuid,
          created_at: `${defaultDate}T08:00:00.000Z`,
        });
      }
    }
    (payload.arusKasRows || []).forEach((row, idx) => {
      const nominal = Number(row.nominal || 0);
      if (nominal <= 0) return;
      const tgl = row.tanggal || defaultDate;
      const rekId = rekIdByKey.get(row.rekening_key) || defaultRekId;
      arusKasBatch.push({
        id: toDeterministicUuid(
          `imp-ak-${tgl}-${row.rekening_key}-${row.tipe}-${nominal}-${row.keterangan}-${idx}`
        ),
        tanggal: tgl,
        rekening_id: rekId,
        tipe: row.tipe || 'MASUK',
        kategori: row.kategori || 'Pemasukan Operasional',
        nominal,
        keterangan: row.keterangan || 'Import Spreadsheet PT SMSI',
        referensi_modul: 'Import Excel',
        created_by: createdByUuid,
        created_at: `${tgl}T09:00:00.000Z`,
      });
    });

    // Batch Pengeluaran (tanggal akurat sesuai isi spreadsheet)
    const pengeluaranBatch: Record<string, unknown>[] = [];
    (payload.pengeluaranRows || []).forEach((row, idx) => {
      const nominal = Number(row.nominal || 0);
      if (nominal <= 0) return;
      const tgl = row.tanggal || defaultDate;
      const rekId = row.rekening_key
        ? rekIdByKey.get(row.rekening_key) || defaultRekId
        : defaultRekId;
      const rowTs = `${tgl}T09:00:00.000Z`;
      pengeluaranBatch.push({
        id: toDeterministicUuid(
          `imp-exp-${tgl}-${row.kategori}-${row.uraian}-${nominal}-${idx}`
        ),
        tanggal: tgl,
        kategori: row.kategori || 'Jaringan',
        uraian: row.uraian || 'Pengeluaran Operasional',
        keterangan: row.keterangan || row.uraian || 'Import Spreadsheet PT SMSI',
        lokasi_proyek: row.lokasi_proyek || 'Kantor & Lapangan PT SMSI',
        nominal,
        status: row.status || 'Dibayar',
        rekening_id: rekId,
        catatan_approval: `Sinkron Excel (${payload.fileName || 'Spreadsheet'})`,
        created_by: createdByUuid,
        approved_by: createdByUuid,
        approved_at: rowTs,
        paid_at: rowTs,
        created_at: rowTs,
      });
    });

    // Batch Piutang
    const piutangBatch: Record<string, unknown>[] = [];
    (payload.piutangRows || []).forEach((row, idx) => {
      const total = Number(row.total_piutang || 0);
      if (total <= 0) return;
      const tgl = row.tanggal || defaultDate;
      piutangBatch.push({
        id: toDeterministicUuid(`imp-piu-${row.nomor_invoice}-${row.nama_pihak}-${idx}`),
        tanggal: tgl,
        nama_pihak: row.nama_pihak,
        nomor_invoice: row.nomor_invoice,
        proyek: row.proyek || 'Proyek PLN PT SMSI',
        total_piutang: total,
        terbayar: Number(row.terbayar || 0),
        sisa_piutang: Number(row.sisa_piutang ?? total),
        jatuh_tempo: row.jatuh_tempo || tgl,
        status: row.status || 'Belum Lunas',
        keterangan: row.keterangan || 'Import Spreadsheet PT SMSI',
        created_by: createdByUuid,
        created_at: `${tgl}T09:00:00.000Z`,
      });
    });

    // Batch Material PLN
    const existingMatByName = new Map<string, string>();
    const existingMatByCode = new Map<string, string>();
    for (const m of [...existingMatJaringan, ...existingMatPrimary]) {
      const nameKey = String(m.nama_material || m.nama || '').trim().toLowerCase();
      const codeKey = String(m.kode_material || m.kode || '').trim().toUpperCase();
      if (nameKey && m.id && !existingMatByName.has(nameKey)) {
        existingMatByName.set(nameKey, String(m.id));
      }
      if (codeKey && m.id && !existingMatByCode.has(codeKey)) {
        existingMatByCode.set(codeKey, String(m.id));
      }
    }
    const materialBatch: Record<string, unknown>[] = (payload.materialRows || []).map((mat) => {
      const nameKey = mat.nama_material.trim().toLowerCase();
      const codeKey = mat.kode_material.trim().toUpperCase();
      const targetId =
        existingMatByName.get(nameKey) ||
        existingMatByCode.get(codeKey) ||
        toDeterministicUuid(`pt-smsi-mat-${nameKey}`);
      return {
        id: targetId,
        kode_material: mat.kode_material,
        kode: mat.kode_material,
        nama_material: mat.nama_material,
        nama: mat.nama_material,
        satuan: mat.satuan || 'Pcs',
        stok_saat_ini: Math.max(0, Number(mat.stok_saat_ini || 0)),
        stok_tersedia: Math.max(0, Number(mat.stok_saat_ini || 0)),
        stok: Math.max(0, Number(mat.stok_saat_ini || 0)),
        stok_minimum: Math.max(0, Number(mat.stok_minimum || 0)),
        stok_min: Math.max(0, Number(mat.stok_minimum || 0)),
        harga_satuan_terakhir: Math.max(0, Number(mat.harga_satuan_terakhir || 0)),
        lokasi_gudang: mat.lokasi_gudang || 'Gudang Utama PT SMSI',
        updated_at: nowIso,
      };
    });

    // Batch Servis Armada
    const allUnits = [...dbArmadaRows, ...metaArmadaRows];
    const resolveArmadaId = (unitCode: string): string => {
      const codeUp = unitCode.trim().toUpperCase();
      const aliases = [codeUp];
      if (codeUp === 'H5T' || codeUp === 'HST') aliases.push('H5T', 'HST');
      if (codeUp === 'K5T' || codeUp === 'KST') aliases.push('K5T', 'KST');
      if (codeUp === 'NY' || codeUp === 'NEW YELLOW') aliases.push('NY', 'NEW YELLOW');

      const matched = allUnits.find((u) => {
        const rec = u as Record<string, unknown>;
        const k1 = String(rec.kode_unit || '').toUpperCase();
        const k2 = String(rec.code_unit || '').toUpperCase();
        const nm = String(rec.nama_unit || rec.nama_kendaraan || '').toUpperCase();
        return aliases.some((al) => k1 === al || k2 === al || nm.includes(al));
      }) as Record<string, unknown> | undefined;
      if (matched?.id) return String(matched.id);
      return toDeterministicUuid(`pt-smsi-armada-${codeUp}`);
    };
    const servisBatch: Record<string, unknown>[] = (payload.servisArmadaRows || []).map(
      (srv, idx) => {
        const armadaId = resolveArmadaId(srv.unit_code);
        return {
          id: toDeterministicUuid(
            `imp-srv-${srv.unit_code}-${srv.tanggal}-${srv.jenis_servis}-${srv.biaya}-${idx}`
          ),
          tanggal: srv.tanggal || defaultDate,
          armada_id: toNullableUuid(armadaId),
          nama_unit: srv.unit_code,
          jenis_servis: srv.jenis_servis,
          bengkel_vendor: srv.bengkel_vendor || 'Bengkel Mitra PT SMSI',
          biaya: Math.max(0, Number(srv.biaya || 0)),
          keterangan: srv.keterangan || srv.jenis_servis,
          rekening_id: defaultRekId,
          created_by: createdByUuid,
          created_at: `${srv.tanggal || defaultDate}T09:00:00.000Z`,
        };
      }
    );

    // Batch Karyawan, Profiles, Payroll & Klaim Makan/BBM
    const karByName = new Map<string, string>();
    for (const k of existingKaryawan) {
      const nm = String(k.nama || '').trim().toLowerCase();
      if (nm && k.id) karByName.set(nm, String(k.id));
    }
    const profileByName = new Map<string, Record<string, unknown>>();
    const profileByEmail = new Map<string, Record<string, unknown>>();
    for (const p of existingProfiles) {
      const nm = String(p.nama_lengkap || '').trim().toLowerCase();
      const em = String(p.email || '').trim().toLowerCase();
      if (nm) profileByName.set(nm, p);
      if (em) profileByEmail.set(em, p);
    }

    const inferRoleFromJabatan = (jab: string): UserRole => {
      const jl = jab.toLowerCase();
      if (jl.includes('mandor')) return 'mandor';
      if (jl.includes('driver') || jl.includes('sopir')) return 'driver';
      if (jl.includes('laden')) return 'laden';
      if (jl.includes('gudang')) return 'staf_gudang';
      if (jl.includes('admin')) return 'admin_kantor';
      return 'karyawan_lapangan';
    };

    const karyawanBatch: Record<string, unknown>[] = [];
    const profilesBatch: Record<string, unknown>[] = [];
    const payrollBatch: Record<string, unknown>[] = [];
    const makanBbmBatch: Record<string, unknown>[] = [];

    for (const emp of payload.karyawanGajiRows || []) {
      const nameKey = emp.nama.trim().toLowerCase();
      const karId =
        karByName.get(nameKey) || toDeterministicUuid(`pt-smsi-kar-${nameKey}`);
      karByName.set(nameKey, karId);

      karyawanBatch.push({
        id: karId,
        nik: emp.nik,
        nik_karyawan: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan || 'Teknisi Lapangan',
        divisi: emp.divisi || 'Operasional Jaringan',
        no_hp: emp.no_hp || '-',
        gaji_pokok: Math.max(0, Number(emp.gaji_pokok || 0)),
        status_aktif: true,
        created_at: nowIso,
      });

      const slugEmail = `${nameKey.replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'staf'}@smsi.co.id`;
      if (!profileByName.has(nameKey) && !profileByEmail.has(slugEmail)) {
        const inferredRole = inferRoleFromJabatan(emp.jabatan);
        profilesBatch.push({
          id: toDeterministicUuid(`pt-smsi-prof-${nameKey}`),
          email: slugEmail,
          nama_lengkap: emp.nama,
          role: inferredRole,
          jabatan: emp.jabatan || 'Teknisi Lapangan',
          status_akun: 'Aktif',
          password_plain: 'smsi1234',
          karyawan_id: karId,
          created_at: nowIso,
        });
        profileByEmail.set(slugEmail, { email: slugEmail });
      }

      if (emp.gaji_pokok > 0 || emp.total_bersih > 0) {
        payrollBatch.push({
          id: toDeterministicUuid(`imp-pay-${tahun}-${bulan}-${karId}`),
          bulan,
          tahun,
          karyawan_id: karId,
          gaji_pokok: Math.max(0, Number(emp.gaji_pokok || 0)),
          lembur: Math.max(0, Number(emp.lembur || 0)),
          tunjangan: Math.max(0, Number(emp.tunjangan || 0)),
          potongan: Math.max(0, Number(emp.potongan || 0)),
          total_bersih: Math.max(0, Number(emp.total_bersih || emp.gaji_pokok || 0)),
          status: emp.status_gaji || 'Dibayar',
          rekening_id: defaultRekId,
          dibayar_at: nowIso,
          created_by: createdByUuid,
          created_at: nowIso,
        });
      }

      if (emp.uang_makan > 0) {
        makanBbmBatch.push({
          id: toDeterministicUuid(`imp-makan-${tahun}-${bulan}-${karId}`),
          tanggal: defaultDate,
          karyawan_id: karId,
          jenis: 'Uang Makan',
          nominal: emp.uang_makan,
          lokasi_proyek: emp.divisi || 'Lapangan PT SMSI',
          keterangan: `Uang Makan Periode ${bulan}/${tahun} (${emp.nama})`,
          rekening_id: defaultRekId,
          status_bayar: 'Dibayar',
          created_by: createdByUuid,
          created_at: nowIso,
        });
      }

      if (emp.bbm > 0) {
        makanBbmBatch.push({
          id: toDeterministicUuid(`imp-bbm-${tahun}-${bulan}-${karId}`),
          tanggal: defaultDate,
          karyawan_id: karId,
          jenis: 'BBM',
          nominal: emp.bbm,
          lokasi_proyek: emp.divisi || 'Lapangan PT SMSI',
          keterangan: `Klaim BBM Periode ${bulan}/${tahun} (${emp.nama})`,
          rekening_id: defaultRekId,
          status_bayar: 'Dibayar',
          created_by: createdByUuid,
          created_at: nowIso,
        });
      }
    }

    // 3. Eksekusi SELURUH bulk upsert per tabel secara paralel dalam 1 gelombang (< 1 detik)
    const [
      bulkRekRes,
      bulkArusRes,
      bulkPengeluaranRes,
      bulkPiutangRes,
      bulkMaterialRes,
      bulkServisRes,
      bulkKaryawanRes,
      bulkProfilesRes,
      bulkPayrollRes,
      bulkMakanBbmRes,
    ] = await Promise.allSettled([
      safeBulkUpsertRows(['rekening'], rekeningBatch),
      safeBulkUpsertRows(['arus_kas'], arusKasBatch),
      safeBulkUpsertRows(['pengeluaran'], pengeluaranBatch),
      safeBulkUpsertRows(['piutang'], piutangBatch),
      safeBulkUpsertRows(['material_jaringan', 'material', 'material_stok'], materialBatch),
      safeBulkUpsertRows(['servis_armada', 'perawatan_armada'], servisBatch),
      safeBulkUpsertRows(['karyawan'], karyawanBatch),
      safeBulkUpsertRows(['profiles'], profilesBatch),
      safeBulkUpsertRows(['gaji_karyawan', 'payroll'], payrollBatch),
      safeBulkUpsertRows(['klaim_makan_bbm', 'makan_bbm'], makanBbmBatch),
    ]);

    const settledNum = (r: PromiseSettledResult<number>): number =>
      r.status === 'fulfilled' ? r.value : 0;

    const syncedRekeningCount = Math.max(
      PT_SMSI_CANONICAL_REKENING.length,
      settledNum(bulkRekRes)
    );
    const syncedArusKasCount = settledNum(bulkArusRes);
    const syncedPengeluaranCount = settledNum(bulkPengeluaranRes);
    const syncedPiutangCount = settledNum(bulkPiutangRes);
    const syncedMaterialCount = settledNum(bulkMaterialRes);
    const syncedServisCount = settledNum(bulkServisRes);
    const syncedKaryawanCount = settledNum(bulkKaryawanRes);
    const syncedProfilesCount = settledNum(bulkProfilesRes);
    const syncedPayrollCount = settledNum(bulkPayrollRes);
    const syncedMakanBbmCount = settledNum(bulkMakanBbmRes);

    const summary = {
      rekening: syncedRekeningCount,
      arus_kas: syncedArusKasCount,
      pengeluaran: syncedPengeluaranCount,
      piutang: syncedPiutangCount,
      material_jaringan: syncedMaterialCount,
      servis_armada: syncedServisCount,
      karyawan: syncedKaryawanCount,
      profiles: syncedProfilesCount,
      gaji_karyawan: syncedPayrollCount,
      klaim_makan_bbm: syncedMakanBbmCount,
    };

    void insertAuditLog(
      currentUser,
      'CREATE',
      'Import Spreadsheet Pusat',
      `import-${tahun}-${bulan}`,
      `Bulk Import Excel "${payload.fileName || 'Spreadsheet'}" (${syncedRekeningCount} rekening, ${syncedArusKasCount} arus kas, ${syncedPengeluaranCount} pengeluaran, ${syncedMaterialCount} material, ${syncedServisCount} servis armada, ${syncedPayrollCount} gaji)`
    );

    return {
      ok: true,
      summary,
      bulan,
      tahun,
    } as T;
  }

  // 8. MODUL 3: KATEGORI & PENGELUARAN
  if (url === '/api/kategori-pengeluaran' && method === 'POST') {
    const cleanNama = String(body.nama || '').trim();
    if (!cleanNama) throw new Error('Nama kategori wajib diisi.');
    const existing = await safeSelectAll(['kategori_pengeluaran']);
    if (existing.some((k) => String(k.nama || '').toLowerCase() === cleanNama.toLowerCase())) {
      throw new Error('Kategori sudah ada.');
    }
    const saved = await safeInsertRow(['kategori_pengeluaran'], {
      id: newUuid(),
      nama: cleanNama,
      deskripsi: String(body.deskripsi || '').trim(),
      is_default: false,
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Kategori Pengeluaran',
      String(saved.id),
      `Tambah kategori pengeluaran "${cleanNama}"`
    );
    return saved as T;
  }

  if (url === '/api/pengeluaran' && method === 'POST') {
    const kategori = String(body.kategori || '').trim();
    const uraian = String(body.uraian || '').trim();
    const lokasiProyek = String(body.lokasi_proyek || '').trim();
    const nominal = Number(body.nominal || 0);
    if (!kategori || !uraian || !lokasiProyek || nominal <= 0) {
      throw new Error('Kategori, uraian, lokasi proyek, dan nominal wajib diisi.');
    }
    const saved = await safeInsertRow(['pengeluaran'], {
      id: newUuid(),
      tanggal: String(body.tanggal || new Date().toISOString().slice(0, 10)),
      kategori,
      uraian,
      keterangan: String(body.keterangan || uraian).trim() || uraian,
      lokasi_proyek: lokasiProyek,
      nominal,
      status: 'Diajukan',
      foto_nota_url: body.foto_nota_url ? String(body.foto_nota_url) : null,
      created_by: toNullableUuid(currentUser.id),
      created_at: new Date().toISOString(),
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Pengeluaran',
      String(saved.id),
      `Ajukan pengeluaran ${kategori}: ${uraian} (Rp ${nominal.toLocaleString('id-ID')})`
    );
    return {
      ...saved,
      nominal: Number(saved.nominal || nominal),
      created_by_name: currentUser.nama_lengkap,
    } as T;
  }

  if (url.startsWith('/api/pengeluaran/') && url.endsWith('/workflow') && method === 'PATCH') {
    const id = url.replace('/api/pengeluaran/', '').replace('/workflow', '');
    const action = body.action as 'APPROVE' | 'REJECT' | 'PAY' | 'HOLD';
    const catatanApproval = body.catatan_approval ? String(body.catatan_approval).trim() : '';
    const rekeningId = body.rekening_id ? String(body.rekening_id) : '';

    const { data: expRow, error: expErr } = await sb
      .from('pengeluaran')
      .select('*')
      .eq('id', id)
      .single();
    if (expErr || !expRow) throw new Error('Data pengeluaran tidak ditemukan.');

    const now = new Date().toISOString();
    const nominal = Number(expRow.nominal || 0);

    if (action === 'APPROVE') {
      if (expRow.status !== 'Diajukan') {
        throw new Error('Hanya pengajuan berstatus Diajukan yang dapat disetujui.');
      }
      const patch: Record<string, unknown> = {
        status: 'Disetujui',
        catatan_approval: catatanApproval || 'Disetujui',
        approved_by: toNullableUuid(currentUser.id),
        approved_at: now,
      };
      let chosenRekId = rekeningId;
      let rekRowsCount = 0;
      if (!chosenRekId && Boolean(body.auto_pay) && nominal > 0) {
        const { data: rekRows, error: rekFetchErr } = await sb
          .from('rekening')
          .select('id, saldo_berjalan')
          .order('saldo_berjalan', { ascending: false });
        if (rekFetchErr) {
          throw new Error(`Gagal membaca daftar rekening: ${rekFetchErr.message}`);
        }
        rekRowsCount = (rekRows || []).length;
        const sufficient = (rekRows || []).find(
          (r) => Number(r.saldo_berjalan || 0) >= nominal
        );
        if (sufficient?.id) {
          chosenRekId = String(sufficient.id);
        } else if (rekRowsCount > 0) {
          const maxSaldo = Number(rekRows?.[0]?.saldo_berjalan || 0);
          throw new Error(
            `Saldo rekening tidak mencukupi (tertinggi Rp ${maxSaldo.toLocaleString('id-ID')}) untuk ACC pengeluaran Rp ${nominal.toLocaleString('id-ID')}.`
          );
        }
      }
      let autoPaid = false;
      if (chosenRekId && nominal > 0) {
        const ketText = String(expRow.keterangan || expRow.uraian || expRow.kategori || 'Pengeluaran PT SMSI');
        await recordSupabaseCashFlow({
          tanggal: now.slice(0, 10),
          rekening_id: chosenRekId,
          tipe: 'KELUAR',
          kategori: String(expRow.kategori),
          nominal,
          keterangan: `${ketText} (${expRow.lokasi_proyek || 'PT SMSI'})`,
          referensi_modul: 'Pengeluaran',
          referensi_id: id,
          user: currentUser,
        });
        patch.status = 'Dibayar';
        patch.rekening_id = chosenRekId;
        patch.paid_at = now;
        autoPaid = true;
      }
      const updated = await safeUpdateRow(['pengeluaran'], 'id', id, patch);
      await insertAuditLog(
        currentUser,
        autoPaid ? 'PAY' : 'APPROVE',
        'Pengeluaran',
        id,
        `${autoPaid ? 'Setujui & Bayar Otomatis' : 'Setujui'} pengeluaran ${expRow.uraian} (Rp ${nominal.toLocaleString('id-ID')})`
      );
      return { ...updated, nominal: Number(updated.nominal || nominal) } as T;
    }

    if (action === 'REJECT') {
      if (expRow.status !== 'Diajukan') {
        throw new Error('Hanya pengajuan berstatus Diajukan yang dapat ditolak.');
      }
      const reason = catatanApproval || 'Ditolak oleh Direktur Utama';
      const updated = await safeUpdateRow(['pengeluaran'], 'id', id, {
        status: 'Ditolak',
        catatan_approval: reason,
        approved_by: toNullableUuid(currentUser.id),
        approved_at: now,
      });
      await insertAuditLog(
        currentUser,
        'REJECT',
        'Pengeluaran',
        id,
        `Tolak pengeluaran ${expRow.uraian} — Alasan: ${reason}`
      );
      return { ...updated, nominal: Number(updated.nominal || nominal) } as T;
    }

    if (action === 'HOLD') {
      const note = catatanApproval || 'Ditunda / perlu revisi oleh Direktur Utama';
      const updated = await safeUpdateRow(['pengeluaran'], 'id', id, {
        status: 'Diajukan',
        catatan_approval: note,
        approved_by: toNullableUuid(currentUser.id),
        approved_at: now,
      });
      await insertAuditLog(
        currentUser,
        'UPDATE',
        'Pengeluaran',
        id,
        `Tunda / Revisi pengeluaran ${expRow.uraian} — ${note}`
      );
      return { ...updated, nominal: Number(updated.nominal || nominal) } as T;
    }

    if (action === 'PAY') {
      if (expRow.status !== 'Disetujui' && expRow.status !== 'Diajukan') {
        throw new Error('Pengajuan sudah dibayar atau ditolak.');
      }
      if (!rekeningId) {
        throw new Error('Pilih rekening sumber dana untuk pembayaran.');
      }
      await recordSupabaseCashFlow({
        tanggal: now.slice(0, 10),
        rekening_id: rekeningId,
        tipe: 'KELUAR',
        kategori: String(expRow.kategori),
        nominal,
        keterangan: `${expRow.uraian} (${expRow.lokasi_proyek})`,
        referensi_modul: 'Pengeluaran',
        referensi_id: id,
        user: currentUser,
      });
      const patch: Record<string, unknown> = {
        status: 'Dibayar',
        rekening_id: rekeningId,
        paid_at: now,
      };
      if (!expRow.approved_by) {
        patch.approved_by = toNullableUuid(currentUser.id);
        patch.approved_at = now;
      }
      if (catatanApproval) patch.catatan_approval = catatanApproval;
      const updated = await safeUpdateRow(['pengeluaran'], 'id', id, patch);
      await insertAuditLog(
        currentUser,
        'PAY',
        'Pengeluaran',
        id,
        `Bayar pengeluaran ${expRow.uraian} Rp ${nominal.toLocaleString('id-ID')}`
      );
      return { ...updated, nominal: Number(updated.nominal || nominal) } as T;
    }

    throw new Error('Aksi workflow tidak dikenali.');
  }

  // 9. MODUL 4: MAKAN & BBM
  if (url === '/api/makan-bbm' && method === 'POST') {
    const isFieldSelfOnly =
      currentUser.role === 'karyawan_lapangan' || currentUser.role === 'laden';
    const requestedKaryawanId = String(body.karyawan_id || '').trim();
    let karyawanId = requestedKaryawanId;
    const jenis = body.jenis as MakanBbm['jenis'];
    const nominal = Number(body.nominal || 0);
    const lokasiProyek = String(body.lokasi_proyek || '').trim();
    const rekeningId = !isFieldSelfOnly && body.rekening_id ? String(body.rekening_id) : '';
    const cleanDate = String(body.tanggal || new Date().toISOString().slice(0, 10));

    let kar: Record<string, unknown> | null = null;
    if (isFieldSelfOnly) {
      if (currentUser.karyawan_id) {
        const { data: ownRow } = await sb
          .from('karyawan')
          .select('*')
          .eq('id', currentUser.karyawan_id)
          .maybeSingle();
        if (ownRow) kar = ownRow as Record<string, unknown>;
      }
      if (!kar) {
        const { data: allKar } = await sb.from('karyawan').select('*');
        const matched = (allKar || []).find(
          (k) =>
            String(k.nama || '').trim().toLowerCase() ===
            currentUser.nama_lengkap.trim().toLowerCase()
        );
        if (matched) kar = matched as Record<string, unknown>;
      }
      if (kar && requestedKaryawanId && requestedKaryawanId !== String(kar.id)) {
        throw new Error('Anda hanya dapat mengajukan klaim Makan & BBM untuk akun sendiri.');
      }
      if (kar) karyawanId = String(kar.id);
    }

    if (!kar && karyawanId) {
      const { data: karRow } = await sb
        .from('karyawan')
        .select('*')
        .eq('id', karyawanId)
        .maybeSingle();
      if (karRow) kar = karRow as Record<string, unknown>;
    }
    if (!kar || !jenis || nominal <= 0 || !lokasiProyek) {
      throw new Error('Karyawan, jenis, lokasi proyek, dan nominal wajib diisi.');
    }

    const id = newUuid();
    const nowIso = new Date().toISOString();
    let statusBayar: 'Dicatat' | 'Dibayar' = 'Dicatat';
    if (rekeningId) {
      await recordSupabaseCashFlow({
        tanggal: cleanDate,
        rekening_id: rekeningId,
        tipe: 'KELUAR',
        kategori: 'Makan & BBM',
        nominal,
        keterangan: `${jenis} - ${String(kar.nama)} (${lokasiProyek})`,
        referensi_modul: 'Makan & BBM',
        referensi_id: id,
        user: currentUser,
      });
      await safeInsertRow(['pengeluaran'], {
        id: newUuid(),
        tanggal: cleanDate,
        kategori: 'Makan & BBM',
        uraian: `${jenis} - ${String(kar.nama)}`,
        keterangan: `${jenis} - ${String(kar.nama)} (${lokasiProyek})`,
        lokasi_proyek: lokasiProyek,
        nominal,
        status: 'Dibayar',
        rekening_id: rekeningId,
        catatan_approval: `Auto-sinkron klaim ${jenis} (${String(kar.nama)})`,
        created_by: toNullableUuid(currentUser.id),
        approved_by: toNullableUuid(currentUser.id),
        approved_at: nowIso,
        paid_at: nowIso,
        created_at: nowIso,
      });
      statusBayar = 'Dibayar';
    }

    const saved = await safeInsertRow(['makan_bbm', 'klaim_makan_bbm'], {
      id,
      tanggal: cleanDate,
      karyawan_id: String(kar.id),
      jenis,
      nominal,
      lokasi_proyek: lokasiProyek,
      keterangan: String(body.keterangan || '').trim(),
      foto_nota_url: body.foto_nota_url ? String(body.foto_nota_url) : null,
      rekening_id: rekeningId || null,
      status_bayar: statusBayar,
      created_by: toNullableUuid(currentUser.id),
      created_at: nowIso,
    });

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Makan & BBM',
      id,
      `Input ${jenis} untuk ${String(kar.nama)} sebesar Rp ${nominal.toLocaleString('id-ID')}`
    );

    return {
      ...saved,
      nama_karyawan: String(kar.nama),
      nominal: Number(saved.nominal || nominal),
    } as T;
  }

  if (url.startsWith('/api/makan-bbm/') && url.endsWith('/pay') && method === 'PATCH') {
    const id = url.replace('/api/makan-bbm/', '').replace('/pay', '');
    const rekeningId = String(body.rekening_id || '');
    if (!rekeningId) throw new Error('Pilih rekening sumber dana terlebih dahulu.');

    const makanTable = await resolveTable(['makan_bbm', 'klaim_makan_bbm']);
    const { data: mb, error: mbErr } = await sb
      .from(makanTable)
      .select('*')
      .eq('id', id)
      .single();
    if (mbErr || !mb) throw new Error('Data klaim Makan & BBM tidak ditemukan.');
    if (mb.status_bayar === 'Dibayar') throw new Error('Klaim ini sudah dibayarkan.');

    const { data: kar } = await sb
      .from('karyawan')
      .select('nama')
      .eq('id', String(mb.karyawan_id))
      .maybeSingle();
    const namaKaryawan = String(kar?.nama || 'Karyawan');
    const nominal = Number(mb.nominal || 0);
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const jenisLabel = String(mb.jenis || 'Makan & BBM');
    const lokasi = String(mb.lokasi_proyek || 'Lapangan PT SMSI');

    await recordSupabaseCashFlow({
      tanggal: todayStr,
      rekening_id: rekeningId,
      tipe: 'KELUAR',
      kategori: 'Makan & BBM',
      nominal,
      keterangan: `${jenisLabel} - ${namaKaryawan} (${lokasi})`,
      referensi_modul: 'Makan & BBM',
      referensi_id: id,
      user: currentUser,
    });

    await safeInsertRow(['pengeluaran'], {
      id: newUuid(),
      tanggal: todayStr,
      kategori: 'Makan & BBM',
      uraian: `${jenisLabel} - ${namaKaryawan}`,
      keterangan: `${jenisLabel} - ${namaKaryawan} (${lokasi})`,
      lokasi_proyek: lokasi,
      nominal,
      status: 'Dibayar',
      rekening_id: rekeningId,
      catatan_approval: `Auto-sinkron pembayaran ${jenisLabel} (${namaKaryawan})`,
      created_by: toNullableUuid(currentUser.id),
      approved_by: toNullableUuid(currentUser.id),
      approved_at: nowIso,
      paid_at: nowIso,
      created_at: nowIso,
    });

    const updated = await safeUpdateRow(['makan_bbm', 'klaim_makan_bbm'], 'id', id, {
      status_bayar: 'Dibayar',
      rekening_id: rekeningId,
    });

    await insertAuditLog(
      currentUser,
      'PAY',
      'Makan & BBM',
      id,
      `Bayar klaim ${jenisLabel} ${namaKaryawan} Rp ${nominal.toLocaleString('id-ID')}`
    );

    return {
      ...updated,
      nama_karyawan: namaKaryawan,
      nominal,
    } as T;
  }

  // 10. MODUL 5: MATERIAL
  if (url === '/api/material' && method === 'POST') {
    const kode = String(body.kode_material || '').trim().toUpperCase();
    const nama = String(body.nama_material || '').trim();
    const satuan = String(body.satuan || '').trim();
    const initStock = Math.max(0, Number(body.stok_saat_ini || 0));
    if (!kode || !nama || !satuan) {
      throw new Error('Kode, nama material, dan satuan wajib diisi.');
    }
    const saved = await safeInsertRow(['material', 'material_stok', 'material_jaringan'], {
      id: newUuid(),
      kode_material: kode,
      nama_material: nama,
      satuan,
      stok_saat_ini: initStock,
      stok_tersedia: initStock,
      stok_minimum: Math.max(0, Number(body.stok_minimum || 0)),
      harga_satuan_terakhir: Math.max(0, Number(body.harga_satuan_terakhir || 0)),
      lokasi_gudang: String(body.lokasi_gudang || 'Gudang Utama PT SMSI').trim(),
      foto_url: body.foto_url ? String(body.foto_url).trim() : null,
      updated_at: new Date().toISOString(),
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Gudang & Fasilitas',
      String(saved.id),
      `Tambah material ${kode} - ${nama}`
    );
    return {
      ...saved,
      stok_saat_ini: Number(saved.stok_saat_ini ?? saved.stok_tersedia ?? 0),
      stok_minimum: Number(saved.stok_minimum ?? 0),
      harga_satuan_terakhir: Number(saved.harga_satuan_terakhir || 0),
    } as T;
  }

  if (url === '/api/material/transaksi' && method === 'POST') {
    const materialId = String(body.material_id || '');
    const tipe = body.tipe as MaterialTransaksi['tipe'];
    const numQty = Number(body.qty || 0);
    if ((currentUser.role === 'mandor' || currentUser.role === 'laden') && tipe !== 'PEMAKAIAN') {
      throw new Error('Mandor/Laden hanya dapat mencatat pemakaian material proyek.');
    }

    let mat: Record<string, unknown> | null = null;
    let foundMatTable = 'material';
    for (const candidate of ['material', 'material_stok', 'material_jaringan']) {
      try {
        const { data: rowData, error: rowErr } = await sb
          .from(candidate)
          .select('*')
          .eq('id', materialId)
          .maybeSingle();
        if (!rowErr && rowData) {
          mat = rowData as Record<string, unknown>;
          foundMatTable = candidate;
          break;
        }
      } catch {
        // Coba tabel berikutnya
      }
    }
    if (!mat || !tipe || numQty <= 0) {
      throw new Error('Material, jenis transaksi, dan jumlah qty valid wajib diisi.');
    }

    const currentStock = Number(mat.stok_saat_ini ?? mat.stok_tersedia ?? 0);
    const unitPrice = Number(body.harga_satuan ?? mat.harga_satuan_terakhir ?? 0);
    const totalNilai = numQty * unitPrice;
    const cleanDate = String(body.tanggal || new Date().toISOString().slice(0, 10));
    const rekeningId = body.rekening_id ? String(body.rekening_id) : '';
    const trxId = newUuid();
    let nextStock = currentStock;
    let nextPrice = Number(mat.harga_satuan_terakhir || 0);

    if (tipe === 'PEMBELIAN') {
      nextStock = currentStock + numQty;
      if (unitPrice > 0) nextPrice = unitPrice;
      if (rekeningId && totalNilai > 0) {
        await recordSupabaseCashFlow({
          tanggal: cleanDate,
          rekening_id: rekeningId,
          tipe: 'KELUAR',
          kategori: 'Material',
          nominal: totalNilai,
          keterangan: `Pembelian ${numQty} ${mat.satuan} ${mat.nama_material} (${body.pembeli_supplier || 'Supplier'})`,
          referensi_modul: 'Material',
          referensi_id: trxId,
          user: currentUser,
        });
      }
    } else if (tipe === 'PEMAKAIAN') {
      if (currentStock < numQty) {
        throw new Error(`Stok ${mat.nama_material} tidak mencukupi (tersedia ${currentStock} ${mat.satuan}).`);
      }
      nextStock = currentStock - numQty;
    } else if (tipe === 'PENJUALAN_SISA') {
      if (currentStock < numQty) {
        throw new Error(`Stok ${mat.nama_material} tidak mencukupi untuk penjualan sisa.`);
      }
      nextStock = currentStock - numQty;
      if (rekeningId && totalNilai > 0) {
        await recordSupabaseCashFlow({
          tanggal: cleanDate,
          rekening_id: rekeningId,
          tipe: 'MASUK',
          kategori: 'Penjualan Material Sisa',
          nominal: totalNilai,
          keterangan: `Penjualan sisa ${numQty} ${mat.satuan} ${mat.nama_material} ke ${body.pembeli_supplier || 'Pembeli'}`,
          referensi_modul: 'Material',
          referensi_id: trxId,
          user: currentUser,
        });
      }
    }

    const updatedMat = await safeUpdateRow([foundMatTable, 'material', 'material_stok', 'material_jaringan'], 'id', materialId, {
      stok_saat_ini: nextStock,
      stok_tersedia: nextStock,
      harga_satuan_terakhir: nextPrice,
      updated_at: new Date().toISOString(),
    });

    const savedTrx = await safeInsertRow(['material_transaksi'], {
      id: trxId,
      tanggal: cleanDate,
      material_id: materialId,
      tipe,
      qty: numQty,
      harga_satuan: unitPrice,
      total_nilai: totalNilai,
      proyek_jaringan: String(body.proyek_jaringan || '').trim(),
      pembeli_supplier: String(body.pembeli_supplier || '').trim(),
      rekening_id: rekeningId || null,
      keterangan: String(body.keterangan || '').trim(),
      created_by: toNullableUuid(currentUser.id),
      created_at: new Date().toISOString(),
    });

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Material',
      trxId,
      `${tipe} ${numQty} ${mat.satuan} ${mat.nama_material}`
    );

    return { trx: savedTrx, material: updatedMat } as T;
  }

  // 11. MODUL 6: ARMADA & SERVIS (CRUD Master Unit Permanen ke public.armada KHUSUS admin_aplikasi & manager_teknik)
  if (url === '/api/armada' && method === 'POST') {
    if (!canManageArmadaRole(currentUser.role, currentUser.peran_hari_ini, currentUser.jabatan)) {
      throw new Error('Akses ditolak. Hanya Admin Aplikasi dan Manager Teknik yang dapat menambah armada.');
    }
    const kode = String(body.kode_unit || body.code_unit || '').trim().toUpperCase();
    const nama = String(body.nama_unit || body.nama_kendaraan || '').trim();
    const rawKategori = String(body.kategori_armada || body.jenis || 'Truk').trim();
    const validCategories: FleetCategory[] = ['Truk', 'Pick Up', 'LCGC', 'Innova B', 'Innova G', 'Yaris'];
    const kategoriArmada: FleetCategory = validCategories.includes(rawKategori as FleetCategory)
      ? (rawKategori as FleetCategory)
      : 'Truk';
    const jenis: Armada['jenis'] =
      rawKategori === 'Alat Kerja Jaringan' ? 'Alat Kerja Jaringan' : 'Kendaraan Operasional';
    const punyaCrane = Boolean(body.punya_crane) || /crane/i.test(nama);
    if (!kode || !nama) {
      throw new Error('Kode unit dan nama unit wajib diisi.');
    }
    const newId = newUuid();
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    const platNomor = String(body.plat_nomor || '-').trim().toUpperCase();
    const pemegang = String(body.pemegang || '-').trim();
    const kondisi = (body.kondisi as Armada['kondisi']) || 'Baik';

    let savedRecord: Record<string, unknown>;
    try {
      savedRecord = await safeInsertRow(['armada'], {
        id: newId,
        kode_unit: kode,
        code_unit: kode,
        nama_unit: nama,
        nama_kendaraan: nama,
        jenis,
        kategori_armada: kategoriArmada,
        punya_crane: punyaCrane,
        plat_nomor: platNomor,
        pemegang,
        kondisi,
        foto_url: body.foto_url ? String(body.foto_url).trim() : null,
        tgl_ganti_oli_mesin: todayIso,
        tgl_ganti_oli_gardan: todayIso,
        tgl_ganti_ban: todayIso,
        kondisi_crane: punyaCrane ? 'Normal' : null,
        driver_aktif: pemegang,
        created_at: nowIso,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan unit armada ke Supabase.';
      if (/duplicate key|23505|unique constraint/i.test(msg)) {
        throw new Error(`Kode unit "${kode}" sudah terdaftar di tabel armada Supabase.`);
      }
      throw new Error(`Gagal menambah armada ke Supabase: ${msg}`);
    }

    const finalId = String(savedRecord.id || newId);
    const newArmada: Armada = {
      id: finalId,
      kode_unit: String(savedRecord.kode_unit || savedRecord.code_unit || kode),
      nama_unit: String(savedRecord.nama_unit || savedRecord.nama_kendaraan || nama),
      jenis: (savedRecord.jenis as Armada['jenis']) || jenis,
      kategori_armada: savedRecord.kategori_armada
        ? (String(savedRecord.kategori_armada) as FleetCategory)
        : kategoriArmada,
      punya_crane: savedRecord.punya_crane !== undefined ? Boolean(savedRecord.punya_crane) : punyaCrane,
      plat_nomor: String(savedRecord.plat_nomor || platNomor),
      pemegang: String(savedRecord.pemegang || pemegang),
      kondisi: (savedRecord.kondisi as Armada['kondisi']) || kondisi,
      foto_url: savedRecord.foto_url
        ? String(savedRecord.foto_url)
        : body.foto_url
          ? String(body.foto_url).trim()
          : undefined,
      tgl_ganti_oli_mesin: savedRecord.tgl_ganti_oli_mesin
        ? String(savedRecord.tgl_ganti_oli_mesin)
        : todayIso,
      tgl_ganti_oli_gardan: savedRecord.tgl_ganti_oli_gardan
        ? String(savedRecord.tgl_ganti_oli_gardan)
        : todayIso,
      tgl_ganti_ban: savedRecord.tgl_ganti_ban ? String(savedRecord.tgl_ganti_ban) : todayIso,
      kondisi_crane: punyaCrane ? 'Normal' : undefined,
      driver_aktif: String(savedRecord.driver_aktif || pemegang),
      created_at: String(savedRecord.created_at || nowIso),
    };

    const fleetMeta = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    if (fleetMeta.length > 0) {
      const existingIdx = fleetMeta.findIndex((u) => u.id === finalId || u.kode_unit === kode);
      if (existingIdx >= 0) fleetMeta[existingIdx] = newArmada;
      else fleetMeta.push(newArmada);
      await saveCloudDoc('armada_meta', fleetMeta);
    }

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Master Armada',
      finalId,
      `Tambah unit ${kode} - ${nama} (${platNomor})`
    );
    return newArmada as T;
  }

  if (url.startsWith('/api/armada/') && method === 'PATCH') {
    if (!canManageArmadaRole(currentUser.role, currentUser.peran_hari_ini, currentUser.jabatan)) {
      throw new Error('Akses ditolak. Hanya Admin Aplikasi dan Manager Teknik yang dapat mengedit unit armada.');
    }
    const armadaId = decodeURIComponent(url.replace('/api/armada/', ''));
    const validCategories: FleetCategory[] = ['Truk', 'Pick Up', 'LCGC', 'Innova B', 'Innova G', 'Yaris'];
    const rawKategori =
      body.kategori_armada !== undefined
        ? String(body.kategori_armada).trim()
        : body.jenis !== undefined
          ? String(body.jenis).trim()
          : undefined;

    const updates: Record<string, unknown> = {};
    if (body.kode_unit !== undefined || body.code_unit !== undefined) {
      const nextKode = String(body.kode_unit ?? body.code_unit ?? '').trim().toUpperCase();
      updates.kode_unit = nextKode;
      updates.code_unit = nextKode;
    }
    if (body.nama_unit !== undefined) {
      updates.nama_unit = String(body.nama_unit).trim();
      updates.nama_kendaraan = String(body.nama_unit).trim();
    }
    if (rawKategori !== undefined) {
      if (validCategories.includes(rawKategori as FleetCategory)) {
        updates.kategori_armada = rawKategori as FleetCategory;
        updates.jenis = 'Kendaraan Operasional';
      } else if (rawKategori === 'Alat Kerja Jaringan' || rawKategori === 'Kendaraan Operasional') {
        updates.jenis = rawKategori;
      }
    }
    if (body.punya_crane !== undefined) updates.punya_crane = Boolean(body.punya_crane);
    if (body.plat_nomor !== undefined) updates.plat_nomor = String(body.plat_nomor).trim().toUpperCase();
    if (body.pemegang !== undefined) updates.pemegang = String(body.pemegang).trim();
    if (body.kondisi !== undefined) updates.kondisi = body.kondisi;
    if (body.foto_url !== undefined) updates.foto_url = body.foto_url ? String(body.foto_url).trim() : null;

    let dbUnit: Record<string, unknown> | null = null;
    const directRes = await sb.from('armada').select('*').eq('id', armadaId).maybeSingle();
    if (!directRes.error && directRes.data) {
      dbUnit = directRes.data as Record<string, unknown>;
    } else {
      const { data: allDbArmada, error: lookupErr } = await sb.from('armada').select('*');
      if (lookupErr) {
        throw new Error(`Gagal membaca tabel armada Supabase: ${lookupErr.message}`);
      }
      dbUnit =
        ((allDbArmada || []) as Record<string, unknown>[]).find(
          (r) =>
            String(r.id || '') === armadaId ||
            String(r.kode_unit || r.code_unit || '') === armadaId
        ) || null;
    }
    if (!dbUnit?.id) {
      throw new Error('Unit armada tidak ditemukan di tabel public.armada Supabase.');
    }

    const dbRowId = String(dbUnit.id);
    const oldKode = String(dbUnit.kode_unit || dbUnit.code_unit || armadaId);
    const updatedDbRow = await safeUpdateRow(['armada'], 'id', dbRowId, updates);

    const updatedArmada: Armada = {
      id: String(updatedDbRow.id || dbRowId),
      kode_unit: String(updatedDbRow.kode_unit || updatedDbRow.code_unit || updates.kode_unit || oldKode),
      nama_unit: String(updatedDbRow.nama_unit || updatedDbRow.nama_kendaraan || updates.nama_unit || ''),
      jenis: (updatedDbRow.jenis as Armada['jenis']) || (updates.jenis as Armada['jenis']) || 'Kendaraan Operasional',
      kategori_armada: updatedDbRow.kategori_armada
        ? (String(updatedDbRow.kategori_armada) as FleetCategory)
        : (updates.kategori_armada as FleetCategory | undefined),
      punya_crane:
        updatedDbRow.punya_crane !== undefined
          ? Boolean(updatedDbRow.punya_crane)
          : (updates.punya_crane as boolean | undefined),
      plat_nomor: String(updatedDbRow.plat_nomor || updates.plat_nomor || '-'),
      pemegang: String(updatedDbRow.pemegang || updates.pemegang || '-'),
      kondisi: (updatedDbRow.kondisi as Armada['kondisi']) || (updates.kondisi as Armada['kondisi']) || 'Baik',
      foto_url: updatedDbRow.foto_url ? String(updatedDbRow.foto_url) : undefined,
      created_at: String(updatedDbRow.created_at || ''),
    };

    const fleetMeta = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    const metaIdx = fleetMeta.findIndex(
      (u) => u.id === dbRowId || u.id === armadaId || u.kode_unit === oldKode
    );
    if (metaIdx >= 0) {
      fleetMeta[metaIdx] = {
        ...fleetMeta[metaIdx],
        ...updatedArmada,
      };
      await saveCloudDoc('armada_meta', fleetMeta);
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Master Armada',
      dbRowId,
      `Perbarui unit armada ${updatedArmada.kode_unit} - ${updatedArmada.nama_unit}`
    );
    return updatedArmada as T;
  }

  if (url.startsWith('/api/armada/') && method === 'DELETE') {
    if (!canManageArmadaRole(currentUser.role, currentUser.peran_hari_ini, currentUser.jabatan)) {
      throw new Error('Akses ditolak. Hanya Admin Aplikasi dan Manager Teknik yang dapat menghapus armada.');
    }
    const armadaId = decodeURIComponent(url.replace('/api/armada/', ''));
    let dbUnit: Record<string, unknown> | null = null;
    const directRes = await sb.from('armada').select('*').eq('id', armadaId).maybeSingle();
    if (!directRes.error && directRes.data) {
      dbUnit = directRes.data as Record<string, unknown>;
    } else {
      const { data: allDbArmada, error: lookupErr } = await sb.from('armada').select('*');
      if (lookupErr) {
        throw new Error(`Gagal memeriksa tabel armada Supabase: ${lookupErr.message}`);
      }
      dbUnit =
        ((allDbArmada || []) as Record<string, unknown>[]).find(
          (r) =>
            String(r.id || '') === armadaId ||
            String(r.kode_unit || r.code_unit || '') === armadaId
        ) || null;
    }
    const targetDbId = dbUnit?.id ? String(dbUnit.id) : armadaId;
    const targetKode = String(dbUnit?.kode_unit || dbUnit?.code_unit || armadaId);

    let { error: delErr } = await sb.from('armada').delete().eq('id', targetDbId);
    if (delErr?.code === '23503') {
      await sb.from('servis_armada').delete().eq('armada_id', targetDbId);
      await sb.from('perawatan_armada').delete().eq('armada_id', targetDbId);
      const retryRes = await sb.from('armada').delete().eq('id', targetDbId);
      delErr = retryRes.error;
    }
    if (delErr) {
      throw new Error(`Gagal menghapus armada dari Supabase: ${delErr.message}`);
    }

    const fleetMeta = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    if (fleetMeta.length > 0) {
      const nextFleetMeta = fleetMeta.filter(
        (u) => u.id !== armadaId && u.id !== targetDbId && u.kode_unit !== targetKode
      );
      if (nextFleetMeta.length !== fleetMeta.length) {
        await saveCloudDoc('armada_meta', nextFleetMeta);
      }
    }

    await insertAuditLog(
      currentUser,
      'DELETE',
      'Master Armada',
      targetDbId,
      `Hapus permanen armada ${targetKode}`
    );
    return { deletedId: targetDbId } as T;
  }

  if (url === '/api/servis-armada' && method === 'POST') {
    const armadaId = String(body.armada_id || '').trim();
    const kodeUnitParam = String(body.kode_unit || body.code_unit || '').trim();
    const jenisServis = String(body.jenis_servis || '').trim();
    const bengkel = String(body.bengkel_vendor || '').trim();
    const numBiaya = Number(body.biaya || 0);
    const rekeningId = body.rekening_id ? String(body.rekening_id) : '';
    const cleanDate = String(body.tanggal || new Date().toISOString().slice(0, 10));

    if (!jenisServis || !bengkel || numBiaya < 0) {
      throw new Error('Jenis servis, bengkel, dan biaya wajib diisi dengan benar.');
    }

    const fleetMeta = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    const metaUnit = fleetMeta.find(
      (u) =>
        (armadaId && (u.id === armadaId || u.kode_unit === armadaId)) ||
        (kodeUnitParam && u.kode_unit === kodeUnitParam)
    );

    const { data: allDbArmada, error: armadaLookupErr } = await sb.from('armada').select('*');
    if (armadaLookupErr) {
      throw new Error(`Gagal memuat data armada Supabase: ${armadaLookupErr.message}`);
    }
    const dbRows = (allDbArmada || []) as Record<string, unknown>[];
    const dbUnit = dbRows.find((u) => {
      const uKode = String(u.kode_unit || u.code_unit || '');
      return (
        (armadaId && String(u.id || '') === armadaId) ||
        (kodeUnitParam && uKode === kodeUnitParam) ||
        (metaUnit?.kode_unit && uKode === metaUnit.kode_unit)
      );
    });

    if (!dbUnit) {
      throw new Error('Unit armada tidak ditemukan di tabel public.armada Supabase.');
    }

    const resolvedDbArmadaId = String(dbUnit.id);
    const unitDisplayName = String(
      dbUnit.nama_unit || dbUnit.nama_kendaraan || metaUnit?.nama_unit || 'Unit Armada'
    );

    const srvId = newUuid();
    if (rekeningId && numBiaya > 0) {
      await recordSupabaseCashFlow({
        tanggal: cleanDate,
        rekening_id: rekeningId,
        tipe: 'KELUAR',
        kategori: 'Armada',
        nominal: numBiaya,
        keterangan: `Servis ${unitDisplayName}: ${jenisServis} (${bengkel})`,
        referensi_modul: 'Armada',
        referensi_id: srvId,
        user: currentUser,
      });
    }

    if (body.kondisi_terbaru && dbUnit?.id) {
      await safeUpdateRow(['armada'], 'id', String(dbUnit.id), {
        kondisi: String(body.kondisi_terbaru),
      });
    }

    // Sinkronkan juga ke armada_meta jika cocok
    if (metaUnit) {
      if (body.kondisi_terbaru) {
        metaUnit.kondisi = body.kondisi_terbaru as Armada['kondisi'];
        if (metaUnit.punya_crane && body.kondisi_terbaru === 'Baik') {
          metaUnit.kondisi_crane = 'Normal';
        }
      }
      if (/oli mesin/i.test(jenisServis)) metaUnit.tgl_ganti_oli_mesin = cleanDate;
      if (/oli matic|transmisi matic|atf/i.test(jenisServis)) metaUnit.tgl_ganti_oli_matic = cleanDate;
      if (/oli gardan|transmisi/i.test(jenisServis) && !/matic|atf/i.test(jenisServis)) {
        metaUnit.tgl_ganti_oli_gardan = cleanDate;
      }
      if (/\bban\b/i.test(jenisServis)) metaUnit.tgl_ganti_ban = cleanDate;
      metaUnit.updated_driver_at = new Date().toISOString();
      await saveCloudDoc('armada_meta', fleetMeta);
    }

    const saved = await safeInsertRow(['servis_armada', 'perawatan_armada'], {
      id: srvId,
      tanggal: cleanDate,
      armada_id: resolvedDbArmadaId,
      jenis_servis: jenisServis,
      bengkel_vendor: bengkel,
      biaya: numBiaya,
      keterangan: String(body.keterangan || '').trim(),
      foto_nota_url: body.foto_nota_url ? String(body.foto_nota_url) : null,
      rekening_id: rekeningId || null,
      created_by: toNullableUuid(currentUser.id),
      created_at: new Date().toISOString(),
    });

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Perawatan Armada',
      srvId,
      `Catat servis ${unitDisplayName} Rp ${numBiaya.toLocaleString('id-ID')}`
    );

    return {
      ...saved,
      nama_unit: unitDisplayName,
      biaya: Number(saved.biaya || numBiaya),
    } as T;
  }

  // 12. MODUL 7: KARYAWAN & PAYROLL
  if (url === '/api/karyawan' && method === 'POST') {
    const nik = String(body.nik || body.nik_karyawan || '').trim().toUpperCase();
    const nama = String(body.nama || '').trim();
    const jabatan = String(body.jabatan || '').trim();
    const gajiPokok = Number(body.gaji_pokok || 0);
    if (!nik || !nama || !jabatan || gajiPokok < 0) {
      throw new Error('NIK, nama, jabatan, dan gaji pokok wajib diisi.');
    }
    const saved = await safeInsertRow(['karyawan'], {
      id: newUuid(),
      nik,
      nik_karyawan: nik,
      nama,
      jabatan,
      divisi: String(body.divisi || 'Operasional Jaringan').trim(),
      no_hp: String(body.no_hp || '').trim(),
      gaji_pokok: gajiPokok,
      status_aktif: true,
      created_at: new Date().toISOString(),
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Master Karyawan',
      String(saved.id),
      `Tambah karyawan ${nama} (${jabatan})`
    );
    return {
      ...saved,
      nik: String(saved.nik || saved.nik_karyawan || nik),
      gaji_pokok: Number(saved.gaji_pokok || gajiPokok),
    } as T;
  }

  if (url === '/api/payroll/generate-batch' && method === 'POST') {
    const m = Number(body.bulan);
    const y = Number(body.tahun);
    if (!m || !y) throw new Error('Bulan dan tahun wajib diisi.');
    const [allKar, allPay] = await Promise.all([
      safeSelectAll(['karyawan']),
      safeSelectMergedTables(['payroll', 'gaji_karyawan']),
    ]);
    const created: Record<string, unknown>[] = [];
    for (const kar of allKar.filter((k) => k.status_aktif !== false)) {
      const exists = allPay.some(
        (p) => String(p.karyawan_id) === String(kar.id) && Number(p.bulan) === m && Number(p.tahun) === y
      );
      if (!exists) {
        const gp = Number(kar.gaji_pokok || 0);
        const saved = await safeInsertRow(['payroll', 'gaji_karyawan'], {
          id: newUuid(),
          bulan: m,
          tahun: y,
          karyawan_id: String(kar.id),
          gaji_pokok: gp,
          lembur: 0,
          tunjangan: 500000,
          potongan: 0,
          total_bersih: gp + 500000,
          status: 'Draft',
          created_by: toNullableUuid(currentUser.id),
          created_at: new Date().toISOString(),
        });
        created.push(saved);
      }
    }
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Payroll',
      `batch-${m}-${y}`,
      `Generate batch gaji periode ${m}/${y} (${created.length} karyawan)`
    );
    return { createdCount: created.length, items: created } as T;
  }

  if (url === '/api/payroll' && method === 'POST') {
    const bulan = Number(body.bulan);
    const tahun = Number(body.tahun);
    const karyawanId = String(body.karyawan_id || '');
    const { data: kar, error: karErr } = await sb
      .from('karyawan')
      .select('*')
      .eq('id', karyawanId)
      .single();
    if (karErr || !kar || !bulan || !tahun) {
      throw new Error('Karyawan dan periode bulan/tahun wajib diisi.');
    }
    const gp = Number(body.gaji_pokok ?? kar.gaji_pokok ?? 0);
    const lb = Number(body.lembur || 0);
    const tj = Number(body.tunjangan || 0);
    const pt = Number(body.potongan || 0);
    const total = Math.max(0, gp + lb + tj - pt);

    const saved = await safeInsertRow(['payroll', 'gaji_karyawan'], {
      id: newUuid(),
      bulan,
      tahun,
      karyawan_id: karyawanId,
      gaji_pokok: gp,
      lembur: lb,
      tunjangan: tj,
      potongan: pt,
      total_bersih: total,
      status: 'Draft',
      created_by: toNullableUuid(currentUser.id),
      created_at: new Date().toISOString(),
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Payroll',
      String(saved.id),
      `Buat slip gaji ${kar.nama} (${bulan}/${tahun}) Rp ${total.toLocaleString('id-ID')}`
    );
    return {
      ...saved,
      nama_karyawan: String(kar.nama),
      jabatan: String(kar.jabatan),
      total_bersih: total,
    } as T;
  }

  if (url.startsWith('/api/payroll/') && url.endsWith('/workflow') && method === 'PATCH') {
    const id = url.replace('/api/payroll/', '').replace('/workflow', '');
    const action = body.action as 'APPROVE' | 'PAY';
    const rekeningId = body.rekening_id ? String(body.rekening_id) : '';

    const payrollTable = await resolveTable(['payroll', 'gaji_karyawan']);
    const { data: pay, error: payErr } = await sb.from(payrollTable).select('*').eq('id', id).single();
    if (payErr || !pay) throw new Error('Data payroll tidak ditemukan.');

    const { data: kar } = await sb
      .from('karyawan')
      .select('nama')
      .eq('id', String(pay.karyawan_id))
      .maybeSingle();
    const namaKaryawan = String(kar?.nama || 'Karyawan');
    const totalBersih = Number(pay.total_bersih || 0);

    if (action === 'APPROVE') {
      const updated = await safeUpdateRow(['payroll', 'gaji_karyawan'], 'id', id, { status: 'Disetujui' });
      await insertAuditLog(
        currentUser,
        'APPROVE',
        'Payroll',
        id,
        `Setujui gaji ${namaKaryawan} (${pay.bulan}/${pay.tahun})`
      );
      return { ...updated, nama_karyawan: namaKaryawan } as T;
    }

    if (action === 'PAY') {
      if (pay.status === 'Dibayar') throw new Error('Gaji ini sudah dibayarkan.');
      if (!rekeningId) throw new Error('Pilih rekening sumber dana pembayaran gaji.');
      const now = new Date().toISOString();
      const todayStr = now.slice(0, 10);
      await recordSupabaseCashFlow({
        tanggal: todayStr,
        rekening_id: rekeningId,
        tipe: 'KELUAR',
        kategori: 'Gaji',
        nominal: totalBersih,
        keterangan: `Pembayaran Gaji ${namaKaryawan} (${pay.bulan}/${pay.tahun})`,
        referensi_modul: 'Payroll',
        referensi_id: id,
        user: currentUser,
      });
      await safeInsertRow(['pengeluaran'], {
        id: newUuid(),
        tanggal: todayStr,
        kategori: 'Gaji & Payroll',
        uraian: `Pembayaran Gaji ${namaKaryawan} (${pay.bulan}/${pay.tahun})`,
        keterangan: `Pembayaran Gaji ${namaKaryawan} (${pay.bulan}/${pay.tahun})`,
        lokasi_proyek: 'Kantor & Lapangan PT SMSI',
        nominal: totalBersih,
        status: 'Dibayar',
        rekening_id: rekeningId,
        catatan_approval: `Auto-sinkron pembayaran gaji (${namaKaryawan})`,
        created_by: toNullableUuid(currentUser.id),
        approved_by: toNullableUuid(currentUser.id),
        approved_at: now,
        paid_at: now,
        created_at: now,
      });
      const updated = await safeUpdateRow(['payroll', 'gaji_karyawan'], 'id', id, {
        status: 'Dibayar',
        rekening_id: rekeningId,
        dibayar_at: now,
      });
      await insertAuditLog(
        currentUser,
        'PAY',
        'Payroll',
        id,
        `Bayar gaji ${namaKaryawan} Rp ${totalBersih.toLocaleString('id-ID')}`
      );
      return { ...updated, nama_karyawan: namaKaryawan } as T;
    }

    throw new Error('Aksi payroll tidak valid.');
  }

  if (url === '/api/payroll/bayar-semua' && method === 'POST') {
    const m = Number(body.bulan);
    const y = Number(body.tahun);
    const rekeningId = String(body.rekening_id || '');
    if (!m || !y || !rekeningId) {
      throw new Error('Periode bulan/tahun dan rekening sumber dana wajib dipilih.');
    }

    const monthPrefix = `${y}-${String(m).padStart(2, '0')}`;
    const [allKar, allPay, allMakan] = await Promise.all([
      safeSelectAll(['karyawan']),
      safeSelectMergedTables(['payroll', 'gaji_karyawan']),
      safeSelectMergedTables(['makan_bbm', 'klaim_makan_bbm']),
    ]);

    const karNameMap = new Map<string, string>();
    for (const k of allKar) {
      karNameMap.set(String(k.id), String(k.nama || 'Karyawan'));
    }

    const unpaidPayrolls = allPay.filter(
      (p) => Number(p.bulan) === m && Number(p.tahun) === y && p.status !== 'Dibayar'
    );
    const unpaidMakans = allMakan.filter(
      (mb) => String(mb.tanggal || '').startsWith(monthPrefix) && mb.status_bayar !== 'Dibayar'
    );

    const totalNeeded =
      unpaidPayrolls.reduce((s, p) => s + Number(p.total_bersih || 0), 0) +
      unpaidMakans.reduce((s, mb) => s + Number(mb.nominal || 0), 0);

    if (totalNeeded <= 0) {
      return { paidPayrollCount: 0, paidMakanCount: 0, totalNominal: 0 } as T;
    }

    const { data: rekBefore } = await sb
      .from('rekening')
      .select('nama_bank, saldo_berjalan')
      .eq('id', rekeningId)
      .single();
    if (!rekBefore) throw new Error('Rekening bank tidak ditemukan.');
    const saldoSaatIni = Number(rekBefore.saldo_berjalan || 0);
    if (saldoSaatIni < totalNeeded) {
      throw new Error(
        `Saldo ${String(rekBefore.nama_bank || 'Rekening')} (Rp ${saldoSaatIni.toLocaleString(
          'id-ID'
        )}) tidak mencukupi untuk total bayar Rp ${totalNeeded.toLocaleString('id-ID')}.`
      );
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    let paidPayrollCount = 0;
    let paidMakanCount = 0;

    for (const p of unpaidPayrolls) {
      const pid = String(p.id);
      const nominal = Number(p.total_bersih || 0);
      const namaKar = karNameMap.get(String(p.karyawan_id)) || 'Karyawan';
      if (nominal > 0) {
        await recordSupabaseCashFlow({
          tanggal: todayStr,
          rekening_id: rekeningId,
          tipe: 'KELUAR',
          kategori: 'Gaji',
          nominal,
          keterangan: `Pembayaran Gaji ${namaKar} (${m}/${y})`,
          referensi_modul: 'Payroll',
          referensi_id: pid,
          user: currentUser,
        });
        await safeInsertRow(['pengeluaran'], {
          id: newUuid(),
          tanggal: todayStr,
          kategori: 'Gaji & Payroll',
          uraian: `Pembayaran Gaji ${namaKar} (${m}/${y})`,
          keterangan: `Pembayaran Gaji ${namaKar} (${m}/${y})`,
          lokasi_proyek: 'Kantor & Lapangan PT SMSI',
          nominal,
          status: 'Dibayar',
          rekening_id: rekeningId,
          catatan_approval: `Auto-sinkron Bayar Semua (${namaKar})`,
          created_by: toNullableUuid(currentUser.id),
          approved_by: toNullableUuid(currentUser.id),
          approved_at: nowIso,
          paid_at: nowIso,
          created_at: nowIso,
        });
      }
      await safeUpdateRow(['payroll', 'gaji_karyawan'], 'id', pid, {
        status: 'Dibayar',
        rekening_id: rekeningId,
        dibayar_at: nowIso,
      });
      paidPayrollCount += 1;
    }

    for (const mb of unpaidMakans) {
      const mid = String(mb.id);
      const nominal = Number(mb.nominal || 0);
      const namaKar = karNameMap.get(String(mb.karyawan_id)) || 'Karyawan';
      const jenisLabel = String(mb.jenis || 'Makan & BBM');
      const lokasi = String(mb.lokasi_proyek || 'Lapangan PT SMSI');
      if (nominal > 0) {
        await recordSupabaseCashFlow({
          tanggal: todayStr,
          rekening_id: rekeningId,
          tipe: 'KELUAR',
          kategori: 'Makan & BBM',
          nominal,
          keterangan: `${jenisLabel} - ${namaKar} (${lokasi})`,
          referensi_modul: 'Makan & BBM',
          referensi_id: mid,
          user: currentUser,
        });
        await safeInsertRow(['pengeluaran'], {
          id: newUuid(),
          tanggal: todayStr,
          kategori: 'Makan & BBM',
          uraian: `${jenisLabel} - ${namaKar}`,
          keterangan: `${jenisLabel} - ${namaKar} (${lokasi})`,
          lokasi_proyek: lokasi,
          nominal,
          status: 'Dibayar',
          rekening_id: rekeningId,
          catatan_approval: `Auto-sinkron Bayar Semua (${namaKar})`,
          created_by: toNullableUuid(currentUser.id),
          approved_by: toNullableUuid(currentUser.id),
          approved_at: nowIso,
          paid_at: nowIso,
          created_at: nowIso,
        });
      }
      await safeUpdateRow(['makan_bbm', 'klaim_makan_bbm'], 'id', mid, {
        status_bayar: 'Dibayar',
        rekening_id: rekeningId,
      });
      paidMakanCount += 1;
    }

    await insertAuditLog(
      currentUser,
      'PAY',
      'Payroll',
      `batch-pay-${m}-${y}`,
      `Bayar Semua SDM (${m}/${y}): ${paidPayrollCount} gaji + ${paidMakanCount} makan/BBM = Rp ${totalNeeded.toLocaleString(
        'id-ID'
      )}`
    );

    return {
      paidPayrollCount,
      paidMakanCount,
      totalNominal: totalNeeded,
    } as T;
  }

  // 13. MODUL 8: PIUTANG
  if (url === '/api/piutang' && method === 'POST') {
    const namaPihak = String(body.nama_pihak || '').trim();
    const nomorInvoice = String(body.nomor_invoice || '').trim();
    const proyek = String(body.proyek || '').trim();
    const total = Number(body.total_piutang || 0);
    const jatuhTempo = String(body.jatuh_tempo || '');
    if (!namaPihak || !nomorInvoice || !proyek || total <= 0 || !jatuhTempo) {
      throw new Error('Pihak penagihan, nomor invoice, proyek, nominal, dan tanggal jatuh tempo wajib diisi.');
    }
    const saved = await safeInsertRow(['piutang'], {
      id: newUuid(),
      tanggal: String(body.tanggal || new Date().toISOString().slice(0, 10)),
      nama_pihak: namaPihak,
      nomor_invoice: nomorInvoice,
      proyek,
      total_piutang: total,
      terbayar: 0,
      sisa_piutang: total,
      jatuh_tempo: jatuhTempo,
      status: 'Belum Lunas',
      keterangan: String(body.keterangan || '').trim(),
      created_by: toNullableUuid(currentUser.id),
      created_at: new Date().toISOString(),
    });
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Piutang',
      String(saved.id),
      `Catat piutang ${nomorInvoice} (${namaPihak}) Rp ${total.toLocaleString('id-ID')}`
    );
    return {
      ...saved,
      total_piutang: Number(saved.total_piutang || total),
      terbayar: Number(saved.terbayar || 0),
      sisa_piutang: Number(saved.sisa_piutang || total),
    } as T;
  }

  if (url.startsWith('/api/piutang/') && url.endsWith('/bayar') && method === 'POST') {
    const id = url.replace('/api/piutang/', '').replace('/bayar', '');
    const bayar = Number(body.nominal_bayar || 0);
    const rekeningId = String(body.rekening_id || '');
    const cleanDate = String(body.tanggal || new Date().toISOString().slice(0, 10));
    const ket = body.keterangan ? String(body.keterangan).trim() : '';

    const { data: piu, error: piuErr } = await sb.from('piutang').select('*').eq('id', id).single();
    if (piuErr || !piu) throw new Error('Data piutang tidak ditemukan.');

    const sisa = Number(piu.sisa_piutang || 0);
    const totalPiutang = Number(piu.total_piutang || 0);
    const terbayarLama = Number(piu.terbayar || 0);
    if (bayar <= 0 || bayar > sisa || !rekeningId) {
      throw new Error('Nominal bayar tidak valid atau melebihi sisa piutang, dan rekening wajib dipilih.');
    }

    await recordSupabaseCashFlow({
      tanggal: cleanDate,
      rekening_id: rekeningId,
      tipe: 'MASUK',
      kategori: 'Pelunasan Piutang',
      nominal: bayar,
      keterangan: `Pembayaran ${piu.nomor_invoice} - ${piu.nama_pihak}${ket ? ` (${ket})` : ''}`,
      referensi_modul: 'Piutang',
      referensi_id: id,
      user: currentUser,
    });

    const nextTerbayar = terbayarLama + bayar;
    const nextSisa = Math.max(0, totalPiutang - nextTerbayar);
    const nextStatus = nextSisa === 0 ? 'Lunas' : 'Lunas Sebagian';

    const updated = await safeUpdateRow(['piutang'], 'id', id, {
      terbayar: nextTerbayar,
      sisa_piutang: nextSisa,
      status: nextStatus,
    });

    await insertAuditLog(
      currentUser,
      'PAY',
      'Piutang',
      id,
      `Terima pembayaran piutang ${piu.nomor_invoice} sebesar Rp ${bayar.toLocaleString('id-ID')} (Status: ${nextStatus})`
    );
    return {
      ...updated,
      total_piutang: totalPiutang,
      terbayar: nextTerbayar,
      sisa_piutang: nextSisa,
    } as T;
  }

  // 14. MODUL 9 & 10: PROFIL, ABSENSI GEOFENCING & KINERJA
  if (url === '/api/profil/foto' && method === 'POST') {
    const cleanUrl = String(body.foto_profil_url || '').trim();
    if (!cleanUrl) throw new Error('URL foto profil tidak valid.');
    if (isUuid(currentUser.id)) {
      await safeUpdateRow(['profiles'], 'id', currentUser.id, { foto_profil_url: cleanUrl });
    }
    const updatedUser: UserProfile = { ...currentUser, foto_profil_url: cleanUrl };
    rememberActiveUser(updatedUser, options?.token);
    await insertAuditLog(
      updatedUser,
      'UPDATE',
      'Profil Karyawan',
      updatedUser.id,
      `Memperbarui foto profil ${updatedUser.nama_lengkap}`
    );
    return { user: toSafeClientUser(updatedUser) } as T;
  }

  if (url === '/api/absensi/check-in' && method === 'POST') {
    const karId = await ensureSupabaseLinkedKaryawan(currentUser);
    const { data: karRow } = await sb
      .from('karyawan')
      .select('id, nama, divisi')
      .eq('id', karId)
      .maybeSingle();
    const displayName = String(karRow?.nama || currentUser.nama_lengkap);
    const displayDivisi = String(karRow?.divisi || 'Operasional Jaringan');

    const cfgRows = await safeSelectAll(['pengaturan_absensi']);
    const cfg: PengaturanAbsensi = cfgRows[0]
      ? {
          jam_masuk: String(cfgRows[0].jam_masuk || '08:00'),
          toleransi_terlambat_menit: Number(cfgRows[0].toleransi_terlambat_menit ?? 15),
          jam_pulang: String(cfgRows[0].jam_pulang || '17:00'),
          nama_lokasi: String(cfgRows[0].nama_lokasi || 'Kantor Pusat PT SMSI'),
          latitude: Number(cfgRows[0].latitude ?? -6.178306),
          longitude: Number(cfgRows[0].longitude ?? 106.631889),
          radius_meter: Number(cfgRows[0].radius_meter ?? 150),
          updated_at: String(cfgRows[0].updated_at || new Date().toISOString()),
        }
      : DEFAULT_PENGATURAN_ABSENSI;

    const useSim = Boolean(body.mode_simulasi);
    const rawLat = body.latitude;
    const rawLng = body.longitude;
    const hasCoords =
      useSim ||
      (rawLat !== null &&
        rawLat !== undefined &&
        rawLat !== '' &&
        rawLng !== null &&
        rawLng !== undefined &&
        rawLng !== '' &&
        Number.isFinite(Number(rawLat)) &&
        Number.isFinite(Number(rawLng)));

    const lat = hasCoords ? (useSim ? cfg.latitude : Number(rawLat)) : null;
    const lng = hasCoords ? (useSim ? cfg.longitude : Number(rawLng)) : null;
    const jarakMeter =
      hasCoords && lat !== null && lng !== null
        ? useSim
          ? 0
          : calculateHaversineDistanceMeters(lat, lng, cfg.latitude, cfg.longitude)
        : null;

    if (!useSim && jarakMeter !== null && jarakMeter > cfg.radius_meter) {
      throw new Error(
        `Di luar jangkauan geofencing! Jarak Anda ${jarakMeter.toLocaleString('id-ID')} meter dari ${cfg.nama_lokasi} (maksimal ${cfg.radius_meter} meter). Dekati lokasi kantor atau aktifkan Mode Simulasi Lokasi Kantor.`
      );
    }

    const customLokasi = typeof body.lokasi === 'string' ? body.lokasi.trim() : '';
    const lokasiMasukLabel = customLokasi
      ? customLokasi
      : useSim && lat !== null && lng !== null
        ? `${cfg.nama_lokasi} (Simulasi · 0 m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
        : lat !== null && lng !== null
          ? jarakMeter !== null && jarakMeter <= cfg.radius_meter
            ? `${cfg.nama_lokasi} (${jarakMeter} m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
            : `${lat.toFixed(6)}, ${lng.toFixed(6)}`
          : 'Lokasi tidak tersedia (GPS nonaktif)';

    const { tanggal, jam, totalMinutes } = getWibNow();
    const nowIso = new Date().toISOString();
    const userUuid = toNullableUuid(currentUser.id);
    const absTable = await resolveTable(['absensi', 'absensi_karyawan']);
    const { data: todayRows } = await sb
      .from(absTable)
      .select('*')
      .eq('tanggal', tanggal)
      .order('created_at', { ascending: false });

    const existingToday = ((todayRows || []) as Record<string, unknown>[]).find(
      (row) =>
        String(row.karyawan_id || '') === karId ||
        (userUuid && String(row.user_id || '') === userUuid)
    );

    if (existingToday?.jam_masuk) {
      throw new Error(
        `Anda sudah melakukan Absen Masuk hari ini pada pukul ${formatJamWib(String(existingToday.jam_masuk))} WIB.`
      );
    }

    const batasMinutes =
      parseTimeToMinutes(cfg.jam_masuk) + Number(cfg.toleransi_terlambat_menit || 0);
    const isOnTime = totalMinutes <= batasMinutes;
    const statusMasuk = isOnTime ? 'Tepat Waktu' : 'Terlambat';
    const statusSimple = isOnTime ? 'Hadir' : 'Terlambat';

    const rowPayload: Record<string, unknown> = {
      tanggal,
      karyawan_id: karId,
      user_id: userUuid,
      nama_karyawan: displayName,
      divisi: displayDivisi,
      jam_masuk: nowIso,
      lokasi_masuk: lokasiMasukLabel,
      lokasi: lokasiMasukLabel,
      mode_simulasi: useSim,
      status: statusSimple,
      status_masuk: statusMasuk,
    };
    if (lat !== null && lng !== null) {
      rowPayload.lat_masuk = lat;
      rowPayload.lng_masuk = lng;
    }
    if (jarakMeter !== null) {
      rowPayload.jarak_masuk_meter = jarakMeter;
    }

    const saved = existingToday?.id
      ? await safeUpdateRow(['absensi', 'absensi_karyawan'], 'id', String(existingToday.id), rowPayload)
      : await safeInsertRow(['absensi', 'absensi_karyawan'], {
          id: newUuid(),
          ...rowPayload,
          created_at: nowIso,
        });

    // Sinkronisasi peran_hari_ini jika pekerja memilih tugas cepat saat Absen Masuk (self-assign)
    const selectedDailyRole = normalizeDailyFieldRole(body.peran_hari_ini);
    if (selectedDailyRole) {
      try {
        const state = await loadCloudDoc<RotasiMandorState>('rotasi_mandor', createInitialRotasiMandor);
        const emailKey = (currentUser.email || currentUser.id).trim().toLowerCase();
        if (!state.penugasan_harian) state.penugasan_harian = {};
        const prevEntry = state.penugasan_harian[emailKey];
        const entry: PenugasanHarianEntry = {
          key: emailKey,
          email: currentUser.email,
          profile_id: currentUser.id,
          nama: displayName,
          peran_hari_ini: selectedDailyRole,
          tanggal,
          updated_at: nowIso,
          updated_by: `${displayName} (Absen Masuk)`,
          source: 'self_assign',
        };
        state.penugasan_harian[emailKey] = entry;
        state.anggota = (state.anggota || []).map((a) => {
          const isMatch =
            (Boolean(a.profile_id) && a.profile_id === currentUser.id) ||
            a.email.trim().toLowerCase() === emailKey ||
            a.nama.trim().toLowerCase() === displayName.trim().toLowerCase();
          if (!isMatch) return a;
          entry.anggota_id = a.id;
          return {
            ...a,
            peran_hari_ini: selectedDailyRole,
            is_mandor_aktif: selectedDailyRole === 'mandor',
            tanggal_ditunjuk: selectedDailyRole === 'mandor' ? tanggal : a.tanggal_ditunjuk,
          };
        });
        if (!prevEntry || prevEntry.peran_hari_ini !== selectedDailyRole || prevEntry.tanggal !== tanggal) {
          state.riwayat.unshift({
            id: `rot-${newUuid().slice(0, 8)}`,
            tanggal,
            nama_tim: state.nama_tim,
            mandor_baru_nama: `${displayName} → ${DAILY_FIELD_ROLE_LABELS[selectedDailyRole]}`,
            mandor_sebelumnya_nama: prevEntry
              ? DAILY_FIELD_ROLE_LABELS[prevEntry.peran_hari_ini]
              : 'Belum Ditugaskan',
            ditunjuk_oleh: `${displayName} (Self-Assign Absen Masuk)`,
            catatan: 'Pilihan tugas cepat saat melakukan Absen Masuk lapangan',
            created_at: nowIso,
          });
        }
        state.updated_at = nowIso;
        await saveCloudDoc('rotasi_mandor', state);
        if (isUuid(currentUser.id)) {
          try {
            await safeUpdateRow(['profiles'], 'id', currentUser.id, {
              peran_hari_ini: selectedDailyRole,
            });
          } catch {
            // Kolom opsional peran_hari_ini pada tabel profiles mungkin belum dimigrasi
          }
        }
      } catch {
        // Jangan menggagalkan penyimpanan absensi jika sinkronisasi peran harian mengalami kendala
      }
    }

    try {
      await insertAuditLog(
        currentUser,
        existingToday?.id ? 'UPDATE' : 'CREATE',
        'Absensi GPS',
        String(saved.id),
        `Absen Masuk ${displayName} pukul ${jam} WIB (${statusSimple}${selectedDailyRole ? `, tugas: ${DAILY_FIELD_ROLE_LABELS[selectedDailyRole]}` : ''}${jarakMeter !== null ? `, jarak ${jarakMeter}m` : ' [Tanpa GPS]'}${useSim ? ' [Simulasi]' : ''})`
      );
    } catch {
      // Jangan menggagalkan penyimpanan absensi hanya karena log audit gagal
    }

    return {
      ...saved,
      id: String(saved.id),
      tanggal,
      karyawan_id: karId,
      user_id: userUuid || undefined,
      nama_karyawan: displayName,
      divisi: displayDivisi,
      jam_masuk: String(saved.jam_masuk || nowIso),
      status: statusSimple,
      status_masuk: statusMasuk,
      lokasi_masuk: String(saved.lokasi_masuk || lokasiMasukLabel),
      lokasi: String(saved.lokasi || lokasiMasukLabel),
      jarak_masuk_meter:
        saved.jarak_masuk_meter !== null && saved.jarak_masuk_meter !== undefined
          ? Number(saved.jarak_masuk_meter)
          : jarakMeter ?? undefined,
      mode_simulasi: useSim,
      peran_hari_ini: selectedDailyRole,
      created_at: String(saved.created_at || nowIso),
    } as T;
  }

  if (url === '/api/absensi/check-out' && method === 'POST') {
    const karId = await ensureSupabaseLinkedKaryawan(currentUser);
    const { data: karRow } = await sb
      .from('karyawan')
      .select('id, nama, divisi')
      .eq('id', karId)
      .maybeSingle();
    const displayName = String(karRow?.nama || currentUser.nama_lengkap);
    const displayDivisi = String(karRow?.divisi || 'Operasional Jaringan');

    const cfgRows = await safeSelectAll(['pengaturan_absensi']);
    const cfg: PengaturanAbsensi = cfgRows[0]
      ? {
          jam_masuk: String(cfgRows[0].jam_masuk || '08:00'),
          toleransi_terlambat_menit: Number(cfgRows[0].toleransi_terlambat_menit ?? 15),
          jam_pulang: String(cfgRows[0].jam_pulang || '17:00'),
          nama_lokasi: String(cfgRows[0].nama_lokasi || 'Kantor Pusat PT SMSI'),
          latitude: Number(cfgRows[0].latitude ?? -6.178306),
          longitude: Number(cfgRows[0].longitude ?? 106.631889),
          radius_meter: Number(cfgRows[0].radius_meter ?? 150),
          updated_at: String(cfgRows[0].updated_at || new Date().toISOString()),
        }
      : DEFAULT_PENGATURAN_ABSENSI;

    const { tanggal, jam } = getWibNow();
    const nowIso = new Date().toISOString();
    const userUuid = toNullableUuid(currentUser.id);
    const absTable = await resolveTable(['absensi', 'absensi_karyawan']);
    const { data: todayRows } = await sb
      .from(absTable)
      .select('*')
      .eq('tanggal', tanggal)
      .order('created_at', { ascending: false });

    const existingToday = ((todayRows || []) as Record<string, unknown>[]).find(
      (row) =>
        String(row.karyawan_id || '') === karId ||
        (userUuid && String(row.user_id || '') === userUuid)
    );

    if (!existingToday || !existingToday.jam_masuk) {
      throw new Error('Anda belum melakukan Absen Masuk hari ini.');
    }
    if (existingToday.jam_pulang) {
      throw new Error(
        `Anda sudah melakukan Absen Pulang hari ini pada pukul ${formatJamWib(String(existingToday.jam_pulang))} WIB.`
      );
    }

    const useSim = Boolean(body.mode_simulasi);
    const rawLat = body.latitude;
    const rawLng = body.longitude;
    const hasCoords =
      useSim ||
      (rawLat !== null &&
        rawLat !== undefined &&
        rawLat !== '' &&
        rawLng !== null &&
        rawLng !== undefined &&
        rawLng !== '' &&
        Number.isFinite(Number(rawLat)) &&
        Number.isFinite(Number(rawLng)));

    const lat = hasCoords ? (useSim ? cfg.latitude : Number(rawLat)) : null;
    const lng = hasCoords ? (useSim ? cfg.longitude : Number(rawLng)) : null;
    const jarakMeter =
      hasCoords && lat !== null && lng !== null
        ? useSim
          ? 0
          : calculateHaversineDistanceMeters(lat, lng, cfg.latitude, cfg.longitude)
        : null;

    if (!useSim && jarakMeter !== null && jarakMeter > cfg.radius_meter) {
      throw new Error(
        `Di luar jangkauan geofencing! Jarak Anda ${jarakMeter.toLocaleString('id-ID')} meter dari ${cfg.nama_lokasi} (maksimal ${cfg.radius_meter} meter). Dekati lokasi kantor atau aktifkan Mode Simulasi Lokasi Kantor.`
      );
    }

    const customLokasi = typeof body.lokasi === 'string' ? body.lokasi.trim() : '';
    const lokasiPulangLabel = customLokasi
      ? customLokasi
      : useSim && lat !== null && lng !== null
        ? `${cfg.nama_lokasi} (Simulasi · 0 m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
        : lat !== null && lng !== null
          ? jarakMeter !== null && jarakMeter <= cfg.radius_meter
            ? `${cfg.nama_lokasi} (${jarakMeter} m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
            : `${lat.toFixed(6)}, ${lng.toFixed(6)}`
          : 'Lokasi tidak tersedia (GPS nonaktif)';

    const updatePayload: Record<string, unknown> = {
      jam_pulang: nowIso,
      lokasi_pulang: lokasiPulangLabel,
    };
    if (lat !== null && lng !== null) {
      updatePayload.lat_pulang = lat;
      updatePayload.lng_pulang = lng;
    }
    if (jarakMeter !== null) {
      updatePayload.jarak_pulang_meter = jarakMeter;
    }

    const updated = await safeUpdateRow(
      ['absensi', 'absensi_karyawan'],
      'id',
      String(existingToday.id),
      updatePayload
    );

    try {
      await insertAuditLog(
        currentUser,
        'UPDATE',
        'Absensi GPS',
        String(existingToday.id),
        `Absen Pulang ${displayName} pukul ${jam} WIB (${jarakMeter !== null ? `jarak ${jarakMeter}m` : 'Tanpa GPS'}${useSim ? ' [Simulasi]' : ''})`
      );
    } catch {
      // Jangan menggagalkan penyimpanan absensi hanya karena log audit gagal
    }

    return {
      ...updated,
      id: String(updated.id || existingToday.id),
      tanggal,
      karyawan_id: karId,
      user_id: userUuid || undefined,
      nama_karyawan: displayName,
      divisi: displayDivisi,
      jam_masuk: String(updated.jam_masuk || existingToday.jam_masuk),
      jam_pulang: String(updated.jam_pulang || nowIso),
      lokasi_pulang: String(updated.lokasi_pulang || lokasiPulangLabel),
      jarak_pulang_meter:
        updated.jarak_pulang_meter !== null && updated.jarak_pulang_meter !== undefined
          ? Number(updated.jarak_pulang_meter)
          : jarakMeter ?? undefined,
      status: String(updated.status || existingToday.status || (existingToday.status_masuk === 'Tepat Waktu' ? 'Hadir' : existingToday.status_masuk || 'Hadir')),
      status_masuk: String(updated.status_masuk || existingToday.status_masuk || 'Tepat Waktu'),
      created_at: String(updated.created_at || existingToday.created_at || nowIso),
    } as T;
  }

  if (url === '/api/pengaturan-absensi' && method === 'PUT') {
    const jamMasuk = String(body.jam_masuk || '');
    const jamPulang = String(body.jam_pulang || '');
    const tol = Number(body.toleransi_terlambat_menit);
    const namaLokasi = String(body.nama_lokasi || '').trim();
    const lat = Number(body.latitude);
    const lng = Number(body.longitude);
    const rad = Number(body.radius_meter);

    if (!/^\d{2}:\d{2}$/.test(jamMasuk) || !/^\d{2}:\d{2}$/.test(jamPulang)) {
      throw new Error('Format Jam Masuk dan Jam Pulang harus JJ:MM (contoh 08:00).');
    }
    if (!Number.isFinite(tol) || tol < 0 || tol > 180) {
      throw new Error('Toleransi keterlambatan harus antara 0 hingga 180 menit.');
    }
    if (!namaLokasi || !Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(rad) || rad < 10) {
      throw new Error('Nama lokasi, latitude, longitude, dan radius minimal 10 meter wajib valid.');
    }

    const saved = await safeUpsertRow(
      ['pengaturan_absensi'],
      {
        id: 1,
        jam_masuk: jamMasuk,
        jam_masuk_normal: jamMasuk,
        toleransi_terlambat_menit: Math.round(tol),
        jam_pulang: jamPulang,
        jam_pulang_normal: jamPulang,
        nama_lokasi: namaLokasi,
        latitude: lat,
        longitude: lng,
        radius_meter: Math.round(rad),
        updated_at: new Date().toISOString(),
        updated_by: currentUser.nama_lengkap,
      },
      'id'
    );
    await safeUpsertRow(
      ['lokasi_perusahaan'],
      {
        id: 1,
        nama_lokasi: namaLokasi,
        latitude: lat,
        longitude: lng,
        radius_meter: Math.round(rad),
        updated_at: new Date().toISOString(),
      },
      'id'
    ).catch(() => null);

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Pengaturan Absensi & Geofencing',
      'pengaturan-absensi',
      `Perbarui jam masuk ${jamMasuk}, pulang ${jamPulang}, radius ${Math.round(rad)}m di ${namaLokasi}`
    );
    return saved as T;
  }

  if (url.startsWith('/api/kinerja-karyawan/') && method === 'PUT') {
    const karyawanId = url.replace('/api/kinerja-karyawan/', '');
    const prod = Number(body.skor_produktivitas);
    const k3 = Number(body.skor_k3_nota);
    if (!Number.isFinite(prod) || prod < 0 || prod > 100 || !Number.isFinite(k3) || k3 < 0 || k3 > 100) {
      throw new Error('Skor Produktivitas dan Kepatuhan K3 harus bernilai 0 sampai 100.');
    }
    const { data: kar } = await sb
      .from('karyawan')
      .select('id, nama')
      .eq('id', karyawanId)
      .maybeSingle();
    if (!kar) throw new Error('Data karyawan tidak ditemukan.');

    const cleanNote = String(body.catatan_penilai || '').trim();
    const periodeBulan = new Date().toISOString().slice(0, 7);
    const { data: existingKinerja } = await sb
      .from('kinerja_karyawan')
      .select('*')
      .eq('karyawan_id', karyawanId)
      .limit(1)
      .maybeSingle();

    const payload = {
      periode_bulan: periodeBulan,
      karyawan_id: karyawanId,
      skor_produktivitas: prod,
      skor_produktivitas_lapangan: prod,
      skor_k3_nota: k3,
      skor_kepatuhan_k3_nota: k3,
      persentase_total: Number(((prod + k3) / 2).toFixed(1)),
      catatan_penilai: cleanNote,
      catatan_evaluasi: cleanNote,
      updated_at: new Date().toISOString(),
      updated_by: currentUser.nama_lengkap,
    };

    const saved = existingKinerja
      ? await safeUpdateRow(['kinerja_karyawan'], 'karyawan_id', karyawanId, payload)
      : await safeInsertRow(['kinerja_karyawan'], payload);

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Kinerja Karyawan',
      karyawanId,
      `Perbarui skor kinerja ${String(kar.nama)} (Produktivitas: ${prod}%, K3 & Nota: ${k3}%)`
    );
    return {
      ...saved,
      karyawan_id: karyawanId,
      skor_produktivitas: Number(saved.skor_produktivitas ?? saved.skor_produktivitas_lapangan ?? prod),
      skor_k3_nota: Number(saved.skor_k3_nota ?? saved.skor_kepatuhan_k3_nota ?? k3),
      catatan_penilai: String(saved.catatan_penilai || saved.catatan_evaluasi || cleanNote),
    } as T;
  }

  // ===== MULTI-DIVISION ENDPOINTS (PROYEK, ALAT, INVENTARIS, ROTASI MANDOR, LADEN, DRIVER 12 ARMADA) =====

  // PENAMBAHAN PEKERJAAN & SUB-PEKERJAAN (MANAGER TEKNIK, STAF TEKNIK & ADMIN APLIKASI -> OTOMATIS KE PROGRES MANDOR)
  if (url === '/api/proyek' && method === 'POST') {
    const isTechnicalJob = Boolean(body.is_technical_job);
    const canSubmitWorkflow =
      isFullAccessRole(currentUser.role) ||
      currentUser.role === 'manager_teknik' ||
      (isTechnicalJob && currentUser.role === 'staf_teknik');
    if (!canSubmitWorkflow) {
      throw new Error(
        'Hanya Manager Teknik, Staf Teknik, atau Admin Aplikasi yang dapat menambahkan pekerjaan baru.'
      );
    }

    const namaPelanggan = String(body.nama_pelanggan || '').trim();
    const jenisPekerjaan = String(body.jenis_pekerjaan || '').trim();
    const nama = String(
      body.nama_proyek || (namaPelanggan && jenisPekerjaan ? `${namaPelanggan} - ${jenisPekerjaan}` : namaPelanggan || jenisPekerjaan)
    ).trim();
    const pemberiKerja = String(body.pemberi_kerja || '').trim() || undefined;
    const subKategori = String(body.sub_kategori || '').trim() || undefined;
    const sumberRaw = String(body.sumber_klien || '').trim();
    const sumberKlien: SumberKlien =
      sumberRaw === 'Perusahaan Swasta / Lainnya' ||
      (pemberiKerja && pemberiKerja !== 'PLN UP3 Pekalongan')
        ? 'Perusahaan Swasta / Lainnya'
        : 'PLN';
    const klien = String(
      body.klien ||
        pemberiKerja ||
        (sumberKlien === 'PLN' ? 'PLN UP3 Pekalongan' : 'Perusahaan Swasta')
    ).trim();
    const skemaPembayaran =
      String(body.skema_pembayaran || DEFAULT_SKEMA_PEMBAYARAN).trim() || DEFAULT_SKEMA_PEMBAYARAN;
    const lokasi = String(body.lokasi || '').trim();
    const nilaiKontrakRaw = Number(body.nilai_kontrak ?? 0);
    const nilaiKontrak = Number.isFinite(nilaiKontrakRaw) && nilaiKontrakRaw >= 0 ? nilaiKontrakRaw : 0;
    const estimasiBiayaRaw = body.estimasi_biaya_operasional;
    const estimasiBiaya =
      estimasiBiayaRaw !== undefined && estimasiBiayaRaw !== null && estimasiBiayaRaw !== ''
        ? Math.max(0, Number(estimasiBiayaRaw) || 0)
        : Math.round(nilaiKontrak * 0.7);
    if (!nama) {
      throw new Error('Nama pelanggan / nama pekerjaan wajib diisi.');
    }

    const list = await loadAllProyekUnified();
    const now = new Date().toISOString();
    const prefix = sumberKlien === 'PLN' ? 'PKR-PLN' : 'PKR-SWT';
    const nextCode = `${prefix}-${new Date().getFullYear()}-${String(list.length + 1).padStart(2, '0')}`;
    const proyekId = newUuid();

    const rawSubs = Array.isArray(body.sub_pekerjaan) ? body.sub_pekerjaan : [];
    const builtSubs: SubPekerjaan[] = rawSubs
      .map((s) => {
        const rec = s as Record<string, unknown>;
        const namaSub = String(rec.nama_sub || '').trim();
        if (!namaSub) return null;
        const bobotVal = Math.max(1, Math.min(100, Number(rec.bobot_persen || 0) || 10));
        const alokasiInput = Number(rec.anggaran_alokasi || 0);
        return {
          id: `sub-${newUuid().slice(0, 8)}`,
          proyek_id: proyekId,
          nama_sub: namaSub,
          bobot_persen: bobotVal,
          progres_persen: 0,
          anggaran_alokasi:
            Number.isFinite(alokasiInput) && alokasiInput > 0
              ? alokasiInput
              : Math.round((estimasiBiaya * bobotVal) / 100),
          dana_terpakai: 0,
          penanggung_jawab: String(rec.penanggung_jawab || 'Tim Lapangan').trim(),
          catatan_terakhir: String(rec.catatan_terakhir || '').trim(),
          updated_at: now,
          updated_by: currentUser.nama_lengkap,
        } satisfies SubPekerjaan;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const rawMaterialPln = Array.isArray(body.material_pln) ? body.material_pln : undefined;
    const requestedStatus = String(body.status || '').trim();
    const initialStatus: Proyek['status'] =
      isTechnicalJob
        ? (requestedStatus === 'Selesai' || requestedStatus === 'Tertunda' || requestedStatus === 'Perencanaan'
            ? requestedStatus
            : 'Berjalan')
        : 'Menunggu Dirkeu';

    const newProyek: Proyek = {
      id: proyekId,
      kode_proyek: String(body.kode_proyek || nextCode).trim().toUpperCase(),
      nama_proyek: nama,
      klien,
      sumber_klien: sumberKlien,
      pemberi_kerja: pemberiKerja,
      sub_kategori: subKategori,
      nama_pelanggan: namaPelanggan || undefined,
      jenis_pekerjaan: jenisPekerjaan || undefined,
      file_spk: body.file_spk ? String(body.file_spk) : undefined,
      file_spk_nama: body.file_spk_nama ? String(body.file_spk_nama) : undefined,
      file_gambar_pekerjaan: body.file_gambar_pekerjaan ? String(body.file_gambar_pekerjaan) : undefined,
      file_gambar_pekerjaan_nama: body.file_gambar_pekerjaan_nama
        ? String(body.file_gambar_pekerjaan_nama)
        : undefined,
      file_reservasi: (body.file_reservasi || body.file_reservasi_url)
        ? String(body.file_reservasi || body.file_reservasi_url)
        : undefined,
      file_reservasi_url: (body.file_reservasi_url || body.file_reservasi)
        ? String(body.file_reservasi_url || body.file_reservasi)
        : undefined,
      file_reservasi_nama: body.file_reservasi_nama ? String(body.file_reservasi_nama) : undefined,
      file_surat_jalan: (body.file_surat_jalan || body.file_surat_jalan_url)
        ? String(body.file_surat_jalan || body.file_surat_jalan_url)
        : undefined,
      file_surat_jalan_url: (body.file_surat_jalan_url || body.file_surat_jalan)
        ? String(body.file_surat_jalan_url || body.file_surat_jalan)
        : undefined,
      file_surat_jalan_nama: body.file_surat_jalan_nama ? String(body.file_surat_jalan_nama) : undefined,
      file_daftar_material_url: body.file_daftar_material_url
        ? String(body.file_daftar_material_url)
        : undefined,
      file_daftar_material_nama: body.file_daftar_material_nama
        ? String(body.file_daftar_material_nama)
        : undefined,
      material_pln: rawMaterialPln as Proyek['material_pln'],
      skema_pembayaran: skemaPembayaran,
      lokasi: lokasi || 'Area Kerja PT SMSI Pekalongan',
      nilai_kontrak: nilaiKontrak,
      estimasi_biaya_operasional: estimasiBiaya,
      dana_terpakai: 0,
      progres_total_persen: 0,
      tanggal_mulai: String(body.tanggal_mulai || now.slice(0, 10)),
      target_selesai: String(body.target_selesai || now.slice(0, 10)),
      status: initialStatus,
      catatan_dirtek: String(body.catatan_dirtek || '').trim() || undefined,
      sub_pekerjaan: builtSubs,
      created_by: `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`,
      created_at: now,
      updated_at: now,
    };

    list.unshift(newProyek);
    const savedProyek = (await saveProyekListSynced(list, newProyek)) || newProyek;

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pry-new-${savedProyek.id}`,
        tipe: 'PROYEK_WORKFLOW',
        judul: isTechnicalJob
          ? `Pekerjaan Baru Masuk · ${savedProyek.kode_proyek}`
          : `Pengajuan Proyek Baru · ${savedProyek.kode_proyek}`,
        pesan: isTechnicalJob
          ? `${currentUser.nama_lengkap} menambahkan pekerjaan "${savedProyek.nama_proyek}" (${pemberiKerja || klien}${subKategori ? ` · ${subKategori}` : ''}) dan langsung diteruskan ke Progres Pekerjaan Mandor.`
          : `${currentUser.nama_lengkap} mengajukan "${savedProyek.nama_proyek}" (${sumberKlien}, ${skemaPembayaran}). Menunggu validasi Direktur Keuangan.`,
        severity: isTechnicalJob ? 'info' : 'warning',
        target_roles: isTechnicalJob
          ? ['mandor', 'staf_teknik', 'manager_teknik', 'admin_kantor', 'admin_aplikasi', 'direktur_utama']
          : ['direktur_keuangan', 'direktur_utama', 'manager_teknik', 'admin_kantor', 'admin_aplikasi'],
        referensi_id: savedProyek.id,
        is_read: false,
        created_at: now,
      });

      const suratJalanVal = savedProyek.file_surat_jalan_url || savedProyek.file_surat_jalan;
      const reservasiVal = savedProyek.file_reservasi_url || savedProyek.file_reservasi;
      const daftarMaterialVal = savedProyek.file_daftar_material_url;
      const scannedFromReq = Boolean(body.from_scanner_pdf);

      if (scannedFromReq && suratJalanVal) {
        notifs.unshift({
          id: `notif-sj-scan-${savedProyek.id}-${Date.now().toString(36)}`,
          tipe: 'SURAT_JALAN_SCAN',
          judul: `PDF Hasil Scan Surat Jalan · ${savedProyek.kode_proyek}`,
          pesan: `${currentUser.nama_lengkap} mengirim PDF hasil scan Surat Jalan untuk pekerjaan "${savedProyek.nama_proyek}".`,
          severity: 'info',
          target_roles: ['admin_kantor', 'manager_teknik', 'admin_aplikasi'],
          referensi_id: savedProyek.id,
          file_url: suratJalanVal,
          file_nama: savedProyek.file_surat_jalan_nama || `Surat_Jalan_${savedProyek.kode_proyek}.pdf`,
          is_read: false,
          created_at: now,
        });
      }
      if (Boolean(body.from_scanner_reservasi) && reservasiVal) {
        notifs.unshift({
          id: `notif-res-scan-${savedProyek.id}-${Date.now().toString(36)}`,
          tipe: 'SURAT_JALAN_SCAN',
          judul: `PDF Hasil Scan Surat Reservasi · ${savedProyek.kode_proyek}`,
          pesan: `${currentUser.nama_lengkap} mengirim PDF hasil scan Surat Reservasi untuk pekerjaan "${savedProyek.nama_proyek}".`,
          severity: 'info',
          target_roles: ['admin_kantor', 'manager_teknik', 'admin_aplikasi'],
          referensi_id: savedProyek.id,
          file_url: reservasiVal,
          file_nama: savedProyek.file_reservasi_nama || `Surat_Reservasi_${savedProyek.kode_proyek}.pdf`,
          is_read: false,
          created_at: now,
        });
      }
      if (Boolean(body.from_scanner_material) && daftarMaterialVal) {
        notifs.unshift({
          id: `notif-mat-scan-${savedProyek.id}-${Date.now().toString(36)}`,
          tipe: 'SURAT_JALAN_SCAN',
          judul: `PDF Hasil Scan Daftar Material · ${savedProyek.kode_proyek}`,
          pesan: `${currentUser.nama_lengkap} mengirim PDF hasil scan Daftar Material untuk pekerjaan "${savedProyek.nama_proyek}".`,
          severity: 'info',
          target_roles: ['admin_kantor', 'manager_teknik', 'admin_aplikasi'],
          referensi_id: savedProyek.id,
          file_url: daftarMaterialVal,
          file_nama: savedProyek.file_daftar_material_nama || `Daftar_Material_${savedProyek.kode_proyek}.pdf`,
          is_read: false,
          created_at: now,
        });
      }
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Proyek sudah tersimpan permanen di public.proyek; jangan batalkan respons jika notif gagal
    }

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Proyek',
      savedProyek.id,
      `Tambah pekerjaan ${savedProyek.kode_proyek}: ${savedProyek.nama_proyek} (${pemberiKerja || klien}${subKategori ? ` · ${subKategori}` : ''})`
    );
    return savedProyek as T;
  }

  // UPDATE TABEL MATERIAL PLN & DOKUMEN TEKNIS PEKERJAAN
  if (url.startsWith('/api/proyek/') && url.endsWith('/teknis') && method === 'PATCH') {
    const canEditTeknis =
      isFullAccessRole(currentUser.role) ||
      ['manager_teknik', 'admin_kantor', 'staf_teknik', 'direktur_keuangan'].includes(
        currentUser.role
      );
    if (!canEditTeknis) {
      throw new Error('Anda tidak memiliki kewenangan memperbarui tabel Material pekerjaan.');
    }
    const proyekId = url.replace('/api/proyek/', '').replace('/teknis', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Pekerjaan tidak ditemukan.');

    if (Array.isArray(body.material_pln)) {
      proyek.material_pln = body.material_pln as Proyek['material_pln'];
    }
    if (body.nama_pelanggan !== undefined) proyek.nama_pelanggan = String(body.nama_pelanggan).trim() || undefined;
    if (body.jenis_pekerjaan !== undefined) proyek.jenis_pekerjaan = String(body.jenis_pekerjaan).trim() || undefined;
    if (body.file_spk !== undefined) proyek.file_spk = body.file_spk ? String(body.file_spk) : undefined;
    if (body.file_spk_nama !== undefined) proyek.file_spk_nama = body.file_spk_nama ? String(body.file_spk_nama) : undefined;
    if (body.file_gambar_pekerjaan !== undefined) {
      proyek.file_gambar_pekerjaan = body.file_gambar_pekerjaan
        ? String(body.file_gambar_pekerjaan)
        : undefined;
    }
    if (body.file_gambar_pekerjaan_nama !== undefined) {
      proyek.file_gambar_pekerjaan_nama = body.file_gambar_pekerjaan_nama
        ? String(body.file_gambar_pekerjaan_nama)
        : undefined;
    }
    const incomingReservasi = body.file_reservasi_url ?? body.file_reservasi;
    if (incomingReservasi !== undefined) {
      const resStr = incomingReservasi ? String(incomingReservasi) : undefined;
      proyek.file_reservasi = resStr;
      proyek.file_reservasi_url = resStr;
    }
    if (body.file_reservasi_nama !== undefined) {
      proyek.file_reservasi_nama = body.file_reservasi_nama ? String(body.file_reservasi_nama) : undefined;
    }
    const incomingSuratJalan = body.file_surat_jalan_url ?? body.file_surat_jalan;
    if (incomingSuratJalan !== undefined) {
      const sjStr = incomingSuratJalan ? String(incomingSuratJalan) : undefined;
      proyek.file_surat_jalan = sjStr;
      proyek.file_surat_jalan_url = sjStr;
    }
    if (body.file_surat_jalan_nama !== undefined) {
      proyek.file_surat_jalan_nama = body.file_surat_jalan_nama
        ? String(body.file_surat_jalan_nama)
        : undefined;
    }
    if (body.file_daftar_material_url !== undefined) {
      proyek.file_daftar_material_url = body.file_daftar_material_url
        ? String(body.file_daftar_material_url)
        : undefined;
    }
    if (body.file_daftar_material_nama !== undefined) {
      proyek.file_daftar_material_nama = body.file_daftar_material_nama
        ? String(body.file_daftar_material_nama)
        : undefined;
    }
    const nowIso = new Date().toISOString();
    proyek.updated_at = nowIso;

    const saved = (await saveProyekListSynced(list, proyek)) || proyek;

    const scanDocType = String(body.scan_doc_type || '').trim();
    const shouldNotifyScan = Boolean(body.notify_surat_jalan) || Boolean(body.notify_scanned_doc);
    const scanFileUrl =
      scanDocType === 'surat_reservasi'
        ? saved.file_reservasi_url || saved.file_reservasi
        : scanDocType === 'daftar_material'
          ? saved.file_daftar_material_url || saved.file_surat_jalan_url || saved.file_surat_jalan
          : saved.file_surat_jalan_url || saved.file_surat_jalan;
    const scanFileName =
      scanDocType === 'surat_reservasi'
        ? saved.file_reservasi_nama || `Surat_Reservasi_${saved.kode_proyek}.pdf`
        : scanDocType === 'daftar_material'
          ? saved.file_daftar_material_nama || `Daftar_Material_${saved.kode_proyek}.pdf`
          : saved.file_surat_jalan_nama || `Surat_Jalan_${saved.kode_proyek}.pdf`;
    const scanDocTitle =
      scanDocType === 'surat_reservasi'
        ? 'Surat Reservasi'
        : scanDocType === 'daftar_material'
          ? 'Daftar Material'
          : 'Surat Jalan';

    if (shouldNotifyScan && scanFileUrl) {
      try {
        const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
        notifs.unshift({
          id: `notif-sj-scan-${saved.id}-${Date.now().toString(36)}`,
          tipe: 'SURAT_JALAN_SCAN',
          judul: `PDF Scan ${scanDocTitle} Diterima · ${saved.kode_proyek}`,
          pesan: `${currentUser.nama_lengkap} mengirim PDF hasil scan ${scanDocTitle} untuk pekerjaan "${saved.nama_pelanggan || saved.nama_proyek}" (${Array.isArray(saved.material_pln) ? saved.material_pln.length : 0} baris material).`,
          severity: 'info',
          target_roles: ['admin_kantor', 'manager_teknik', 'admin_aplikasi'],
          referensi_id: saved.id,
          file_url: scanFileUrl,
          file_nama: scanFileName,
          is_read: false,
          created_at: nowIso,
        });
        await saveCloudDoc('notifikasi', notifs.slice(0, 80));
      } catch {
        // Notifikasi gagal tidak membatalkan simpan lampiran
      }
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Proyek',
      saved.id,
      `Perbarui data teknis / Material pekerjaan ${saved.kode_proyek}`
    );
    return saved as T;
  }

  // TAHAP 2A: PERSETUJUAN DIREKTUR KEUANGAN (Menunggu Dirkeu -> Menunggu Dirut / Perlu Revisi / Ditolak)
  if (url.startsWith('/api/proyek/') && url.endsWith('/approve-dirkeu') && method === 'PATCH') {
    if (currentUser.role !== 'direktur_keuangan' && !isFullAccessRole(currentUser.role)) {
      throw new Error('Hanya Direktur Keuangan atau Admin Aplikasi yang berwenang memvalidasi estimasi biaya proyek.');
    }
    const proyekId = url.replace('/api/proyek/', '').replace('/approve-dirkeu', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');
    if (proyek.status !== 'Menunggu Dirkeu' && proyek.status !== 'Perlu Revisi') {
      throw new Error(`Proyek berstatus "${proyek.status}" tidak berada pada antrean validasi Direktur Keuangan.`);
    }

    const decision = String(body.decision || 'approve').trim().toLowerCase();
    const catatan = String(body.catatan || '').trim();
    const now = new Date().toISOString();
    const actorLabel = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;

    if (body.estimasi_biaya_operasional !== undefined && body.estimasi_biaya_operasional !== '') {
      const est = Number(body.estimasi_biaya_operasional);
      if (Number.isFinite(est) && est >= 0) {
        proyek.estimasi_biaya_operasional = est;
      }
    }

    if (decision === 'revisi') {
      if (!catatan) {
        throw new Error('Mohon sertakan catatan revisi untuk Manager Teknik.');
      }
      proyek.status = 'Perlu Revisi';
      proyek.catatan_dirkeu = catatan;
      proyek.approved_dirkeu_by = undefined;
      proyek.approved_dirkeu_at = undefined;
      proyek.approved_dirut_by = undefined;
      proyek.approved_dirut_at = undefined;
    } else if (decision === 'tolak') {
      if (!catatan) {
        throw new Error('Mohon sertakan alasan penolakan proyek.');
      }
      proyek.status = 'Ditolak';
      proyek.catatan_dirkeu = catatan;
      proyek.approved_dirkeu_by = undefined;
      proyek.approved_dirkeu_at = undefined;
      proyek.approved_dirut_by = undefined;
      proyek.approved_dirut_at = undefined;
    } else {
      proyek.status = 'Menunggu Dirut';
      proyek.approved_dirkeu_by = actorLabel;
      proyek.approved_dirkeu_at = now;
      proyek.catatan_dirkeu = catatan || 'Estimasi biaya operasional disetujui dan diteruskan ke Direktur Utama.';

      // TAHAP 1 OTOMATIS: Catat pengeluaran modal kerja sebesar Estimasi Biaya & potong Saldo Rekening (idempoten)
      const estBiaya = Math.max(0, Number(proyek.estimasi_biaya_operasional || 0));
      if (estBiaya > 0 && !proyek.dana_estimasi_dicairkan) {
        const todayStr = now.slice(0, 10);
        const expId = newUuid();
        const ketModal = `Modal Kerja Proyek ${proyek.kode_proyek} · ${proyek.nama_proyek}`;
        let chosenRekId = body.rekening_id ? String(body.rekening_id) : '';
        let rekCount = 0;
        if (!chosenRekId) {
          const { data: rekRows, error: rekErr } = await sb
            .from('rekening')
            .select('id, saldo_berjalan')
            .order('saldo_berjalan', { ascending: false });
          if (rekErr) {
            throw new Error(`Gagal memeriksa rekening bank: ${rekErr.message}`);
          }
          rekCount = (rekRows || []).length;
          const sufficient = (rekRows || []).find(
            (r) => Number(r.saldo_berjalan || 0) >= estBiaya
          );
          if (sufficient?.id) {
            chosenRekId = String(sufficient.id);
          } else if (rekCount > 0) {
            const maxSaldo = Number(rekRows?.[0]?.saldo_berjalan || 0);
            throw new Error(
              `Saldo rekening tidak mencukupi (tertinggi Rp ${maxSaldo.toLocaleString('id-ID')}) untuk mencairkan Estimasi Biaya Proyek sebesar Rp ${estBiaya.toLocaleString('id-ID')}.`
            );
          }
        }

        const savedExp = await safeInsertRow(['pengeluaran'], {
          id: expId,
          tanggal: todayStr,
          kategori: 'Modal Kerja Proyek',
          uraian: ketModal,
          keterangan: ketModal,
          lokasi_proyek: proyek.lokasi || 'Proyek PT SMSI',
          nominal: estBiaya,
          status: 'Disetujui',
          catatan_approval: `Auto-pencairan modal kerja saat approval proyek ${proyek.kode_proyek} oleh ${actorLabel}`,
          created_by: toNullableUuid(currentUser.id),
          approved_by: toNullableUuid(currentUser.id),
          approved_at: now,
          created_at: now,
        });
        const realExpId = String(savedExp?.id || expId);

        if (chosenRekId) {
          await recordSupabaseCashFlow({
            tanggal: todayStr,
            rekening_id: chosenRekId,
            tipe: 'KELUAR',
            kategori: 'Modal Kerja Proyek',
            nominal: estBiaya,
            keterangan: ketModal,
            referensi_modul: 'Proyek',
            referensi_id: proyek.id,
            user: currentUser,
          });
          await safeUpdateRow(['pengeluaran'], 'id', realExpId, {
            status: 'Dibayar',
            rekening_id: chosenRekId,
            paid_at: now,
          });
        }

        proyek.dana_estimasi_dicairkan = true;
        proyek.dana_estimasi_at = now;
        proyek.dana_estimasi_ref_id = realExpId;
        proyek.dana_terpakai = Math.max(Number(proyek.dana_terpakai || 0), estBiaya);
      }
    }

    proyek.updated_at = now;
    await saveProyekListSynced(list, proyek);

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pry-keu-${proyek.id}-${Date.now().toString(36)}`,
        tipe: 'PROYEK_WORKFLOW',
        judul:
          decision === 'approve'
            ? `Disetujui Dir. Keuangan · ${proyek.kode_proyek}`
            : decision === 'revisi'
              ? `Revisi Diminta Dir. Keuangan · ${proyek.kode_proyek}`
              : `Ditolak Dir. Keuangan · ${proyek.kode_proyek}`,
        pesan: `${actorLabel}: ${proyek.nama_proyek} — ${proyek.catatan_dirkeu}`,
        severity: decision === 'approve' ? 'info' : 'warning',
        target_roles:
          decision === 'approve'
            ? ['direktur_utama', 'manager_teknik', 'admin_kantor', 'admin_aplikasi']
            : ['manager_teknik', 'direktur_utama', 'admin_aplikasi'],
        referensi_id: proyek.id,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Proyek sudah tersimpan di public.proyek
    }

    await insertAuditLog(
      currentUser,
      decision === 'approve' ? 'APPROVE' : 'REJECT',
      'Proyek',
      proyek.id,
      `Dir. Keuangan (${decision}) proyek ${proyek.kode_proyek}: status kini ${proyek.status}`
    );
    return proyek as T;
  }

  // TAHAP 2B: PERSETUJUAN FINAL DIREKTUR UTAMA (Wajib Sudah Disetujui Dir. Keuangan!)
  if (url.startsWith('/api/proyek/') && url.endsWith('/approve-dirut') && method === 'PATCH') {
    if (currentUser.role !== 'direktur_utama' && !isFullAccessRole(currentUser.role)) {
      throw new Error('Hanya Direktur Utama atau Admin Aplikasi yang berwenang memberikan approval final proyek.');
    }
    const proyekId = url.replace('/api/proyek/', '').replace('/approve-dirut', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');

    // Hard Gate: Tidak boleh diserahkan ke lapangan sebelum disetujui Direktur Keuangan
    if (proyek.status !== 'Menunggu Dirut' || !proyek.approved_dirkeu_at) {
      throw new Error(
        'Proyek belum disetujui Direktur Keuangan. Validasi biaya wajib selesai sebelum diserahkan ke Staf Teknik.'
      );
    }

    const decision = String(body.decision || 'approve').trim().toLowerCase();
    const catatan = String(body.catatan || '').trim();
    const now = new Date().toISOString();
    const actorLabel = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;

    if (decision === 'revisi') {
      if (!catatan) {
        throw new Error('Mohon sertakan catatan revisi untuk Manager Teknik.');
      }
      proyek.status = 'Perlu Revisi';
      proyek.catatan_dirut = catatan;
      proyek.approved_dirut_by = undefined;
      proyek.approved_dirut_at = undefined;
    } else if (decision === 'tolak') {
      if (!catatan) {
        throw new Error('Mohon sertakan alasan penolakan proyek.');
      }
      proyek.status = 'Ditolak';
      proyek.catatan_dirut = catatan;
      proyek.approved_dirut_by = undefined;
      proyek.approved_dirut_at = undefined;
    } else {
      proyek.status = 'Diserahkan ke Lapangan';
      proyek.approved_dirut_by = actorLabel;
      proyek.approved_dirut_at = now;
      proyek.catatan_dirut =
        catatan || 'Disetujui final oleh Direktur Utama dan diserahkan ke Staf Teknik.';

      // Guard idempoten: bila proyek belum sempat mencairkan estimasi biaya saat approval Dirkeu, cairkan sekarang (tidak pernah dobel)
      const estBiaya = Math.max(0, Number(proyek.estimasi_biaya_operasional || 0));
      if (estBiaya > 0 && !proyek.dana_estimasi_dicairkan) {
        const todayStr = now.slice(0, 10);
        const expId = newUuid();
        const ketModal = `Modal Kerja Proyek ${proyek.kode_proyek} · ${proyek.nama_proyek}`;
        let chosenRekId = body.rekening_id ? String(body.rekening_id) : '';
        if (!chosenRekId) {
          const { data: rekRows, error: rekErr } = await sb
            .from('rekening')
            .select('id, saldo_berjalan')
            .order('saldo_berjalan', { ascending: false });
          if (rekErr) {
            throw new Error(`Gagal memeriksa rekening bank: ${rekErr.message}`);
          }
          const sufficient = (rekRows || []).find(
            (r) => Number(r.saldo_berjalan || 0) >= estBiaya
          );
          if (sufficient?.id) {
            chosenRekId = String(sufficient.id);
          } else if ((rekRows || []).length > 0) {
            const maxSaldo = Number(rekRows?.[0]?.saldo_berjalan || 0);
            throw new Error(
              `Saldo rekening tidak mencukupi (tertinggi Rp ${maxSaldo.toLocaleString('id-ID')}) untuk mencairkan Estimasi Biaya Proyek sebesar Rp ${estBiaya.toLocaleString('id-ID')}.`
            );
          }
        }
        const savedExp = await safeInsertRow(['pengeluaran'], {
          id: expId,
          tanggal: todayStr,
          kategori: 'Modal Kerja Proyek',
          uraian: ketModal,
          keterangan: ketModal,
          lokasi_proyek: proyek.lokasi || 'Proyek PT SMSI',
          nominal: estBiaya,
          status: 'Disetujui',
          catatan_approval: `Auto-pencairan modal kerja saat approval final ${proyek.kode_proyek} oleh ${actorLabel}`,
          created_by: toNullableUuid(currentUser.id),
          approved_by: toNullableUuid(currentUser.id),
          approved_at: now,
          created_at: now,
        });
        const realExpId = String(savedExp?.id || expId);
        if (chosenRekId) {
          await recordSupabaseCashFlow({
            tanggal: todayStr,
            rekening_id: chosenRekId,
            tipe: 'KELUAR',
            kategori: 'Modal Kerja Proyek',
            nominal: estBiaya,
            keterangan: ketModal,
            referensi_modul: 'Proyek',
            referensi_id: proyek.id,
            user: currentUser,
          });
          await safeUpdateRow(['pengeluaran'], 'id', realExpId, {
            status: 'Dibayar',
            rekening_id: chosenRekId,
            paid_at: now,
          });
        }
        proyek.dana_estimasi_dicairkan = true;
        proyek.dana_estimasi_at = now;
        proyek.dana_estimasi_ref_id = realExpId;
        proyek.dana_terpakai = Math.max(Number(proyek.dana_terpakai || 0), estBiaya);
      }
    }

    proyek.updated_at = now;
    await saveProyekListSynced(list, proyek);

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pry-ut-${proyek.id}-${Date.now().toString(36)}`,
        tipe: 'PROYEK_WORKFLOW',
        judul:
          decision === 'approve'
            ? `Proyek Diserahkan ke Lapangan · ${proyek.kode_proyek}`
            : decision === 'revisi'
              ? `Revisi Diminta Dir. Utama · ${proyek.kode_proyek}`
              : `Ditolak Dir. Utama · ${proyek.kode_proyek}`,
        pesan: `${actorLabel}: ${proyek.nama_proyek} — ${proyek.catatan_dirut}`,
        severity: decision === 'approve' ? 'info' : 'warning',
        target_roles:
          decision === 'approve'
            ? ['staf_teknik', 'mandor', 'manager_teknik', 'direktur_keuangan', 'admin_kantor', 'admin_aplikasi']
            : ['manager_teknik', 'direktur_keuangan', 'admin_aplikasi'],
        referensi_id: proyek.id,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Proyek sudah tersimpan di public.proyek
    }

    await insertAuditLog(
      currentUser,
      decision === 'approve' ? 'APPROVE' : 'REJECT',
      'Proyek',
      proyek.id,
      `Dir. Utama (${decision}) proyek ${proyek.kode_proyek}: status kini ${proyek.status}`
    );
    return proyek as T;
  }

  // TAHAP 2C: KONFIRMASI PROYEK SELESAI 100% & PENCAIRAN NILAI KONTRAK (DIREKTUR TEKNIK / ADMIN)
  if (url.startsWith('/api/proyek/') && url.endsWith('/confirm-selesai') && method === 'PATCH') {
    if (currentUser.role !== 'manager_teknik' && !isFullAccessRole(currentUser.role)) {
      throw new Error('Hanya Manager Teknik atau Admin Aplikasi yang dapat mengonfirmasi penyelesaian proyek 100% & mencairkan termin kontrak.');
    }
    const proyekId = url.replace('/api/proyek/', '').replace('/confirm-selesai', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');

    if (proyek.dana_kontrak_masuk) {
      throw new Error(`Nilai kontrak proyek ${proyek.kode_proyek} sudah dicairkan sebelumnya.`);
    }
    const progressPct = Math.max(
      Number(proyek.progres_total_persen || 0),
      calcProjectProgress(proyek)
    );
    if (progressPct < 100) {
      throw new Error(
        `Progres fisik proyek baru mencapai ${progressPct}%. Pencairan termin 100% hanya dapat dilakukan setelah progres mencapai 100%.`
      );
    }

    const nilaiKontrak = Math.max(0, Number(proyek.nilai_kontrak || 0));
    if (nilaiKontrak <= 0) {
      throw new Error('Nilai kontrak proyek tidak valid untuk dicairkan.');
    }

    let chosenRekId = body.rekening_id ? String(body.rekening_id) : '';
    if (!chosenRekId) {
      const { data: rekRows, error: rekErr } = await sb
        .from('rekening')
        .select('id, saldo_berjalan')
        .order('saldo_berjalan', { ascending: false });
      if (rekErr) {
        throw new Error(`Gagal membaca daftar rekening bank: ${rekErr.message}`);
      }
      if (!rekRows || rekRows.length === 0) {
        throw new Error('Belum ada rekening bank aktif di database untuk menerima pencairan kontrak.');
      }
      chosenRekId = String(rekRows[0].id);
    }

    const now = new Date().toISOString();
    const todayStr = now.slice(0, 10);
    const actorLabel = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;
    const ketMasuk = `Pencairan Termin 100% Proyek ${proyek.kode_proyek} · ${proyek.nama_proyek}`;

    const trx = await recordSupabaseCashFlow({
      tanggal: todayStr,
      rekening_id: chosenRekId,
      tipe: 'MASUK',
      kategori: 'Pembayaran Kontrak Proyek',
      nominal: nilaiKontrak,
      keterangan: ketMasuk,
      referensi_modul: 'Proyek',
      referensi_id: proyek.id,
      user: currentUser,
    });

    proyek.status = 'Selesai';
    proyek.progres_total_persen = 100;
    proyek.dana_kontrak_masuk = true;
    proyek.dana_kontrak_at = now;
    proyek.dana_kontrak_ref_id = trx.id;
    proyek.updated_at = now;
    await saveProyekListSynced(list, proyek);

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pry-done-${proyek.id}-${Date.now().toString(36)}`,
        tipe: 'PROYEK_WORKFLOW',
        judul: `Termin Kontrak 100% Cair · ${proyek.kode_proyek}`,
        pesan: `${actorLabel} mengonfirmasi ${proyek.nama_proyek} selesai 100%. Kas masuk Rp ${nilaiKontrak.toLocaleString('id-ID')} telah dicatat otomatis.`,
        severity: 'info',
        target_roles: ['direktur_utama', 'direktur_keuangan', 'admin_kantor', 'admin_aplikasi', 'staf_teknik'],
        referensi_id: proyek.id,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Proyek sudah tersimpan di public.proyek
    }

    await insertAuditLog(
      currentUser,
      'PAY',
      'Proyek',
      proyek.id,
      `Konfirmasi selesai 100% & pencairan termin kontrak ${proyek.kode_proyek}: +Rp ${nilaiKontrak.toLocaleString('id-ID')}`
    );
    return proyek as T;
  }

  // KIRIM ULANG PROYEK YANG PERLU REVISI (MANAGER TEKNIK -> MENUNGGU DIRKEU)
  if (url.startsWith('/api/proyek/') && url.endsWith('/resubmit') && method === 'PATCH') {
    if (currentUser.role !== 'manager_teknik' && !isFullAccessRole(currentUser.role)) {
      throw new Error('Hanya Manager Teknik atau Admin Aplikasi yang dapat mengirim ulang revisi proyek.');
    }
    const proyekId = url.replace('/api/proyek/', '').replace('/resubmit', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');
    if (proyek.status !== 'Perlu Revisi') {
      throw new Error('Hanya proyek berstatus Perlu Revisi yang dapat diajukan ulang.');
    }

    const now = new Date().toISOString();
    if (body.estimasi_biaya_operasional !== undefined) {
      const est = Number(body.estimasi_biaya_operasional);
      if (Number.isFinite(est) && est >= 0) {
        proyek.estimasi_biaya_operasional = est;
      }
    }
    if (body.nilai_kontrak !== undefined) {
      const nk = Number(body.nilai_kontrak);
      if (Number.isFinite(nk) && nk > 0) {
        proyek.nilai_kontrak = nk;
      }
    }
    if (body.catatan_dirtek !== undefined) {
      proyek.catatan_dirtek = String(body.catatan_dirtek).trim();
    }
    proyek.status = 'Menunggu Dirkeu';
    proyek.approved_dirkeu_by = undefined;
    proyek.approved_dirkeu_at = undefined;
    proyek.approved_dirut_by = undefined;
    proyek.approved_dirut_at = undefined;
    proyek.updated_at = now;
    await saveProyekListSynced(list, proyek);

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pry-resub-${proyek.id}-${Date.now().toString(36)}`,
        tipe: 'PROYEK_WORKFLOW',
        judul: `Revisi Diajukan Ulang · ${proyek.kode_proyek}`,
        pesan: `${currentUser.nama_lengkap} mengirim ulang revisi proyek "${proyek.nama_proyek}" untuk validasi ulang Direktur Keuangan.`,
        severity: 'warning',
        target_roles: ['direktur_keuangan', 'direktur_utama', 'admin_kantor', 'admin_aplikasi'],
        referensi_id: proyek.id,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Proyek sudah tersimpan di public.proyek
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Proyek',
      proyek.id,
      `Kirim ulang revisi proyek ${proyek.kode_proyek} ke Direktur Keuangan`
    );
    return proyek as T;
  }

  // TAHAP 3: DISTRIBUSI PEKERJAAN (STAF TEKNIK -> MANDOR -> KARYAWAN LAPANGAN)
  if (url.startsWith('/api/proyek/') && url.endsWith('/distribute') && method === 'PATCH') {
    const canDistribute =
      isFullAccessRole(currentUser.role) ||
      currentUser.role === 'staf_teknik' ||
      currentUser.role === 'mandor' ||
      currentUser.role === 'manager_teknik';
    if (!canDistribute) {
      throw new Error('Anda tidak memiliki kewenangan mendistribusikan pekerjaan proyek ke lapangan.');
    }
    const proyekId = url.replace('/api/proyek/', '').replace('/distribute', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');

    // Hard Gate: Pastikan proyek sudah melewati approval Dirkeu & Dirut
    if (
      proyek.status !== 'Diserahkan ke Lapangan' &&
      proyek.status !== 'Berjalan'
    ) {
      throw new Error(
        `Proyek berstatus "${proyek.status}" belum diserahkan oleh Direktur Utama ke lapangan.`
      );
    }
    if (
      (proyek.approved_dirkeu_at === undefined || proyek.approved_dirut_at === undefined) &&
      proyek.status === 'Diserahkan ke Lapangan'
    ) {
      throw new Error(
        'Proyek wajib mendapat persetujuan Direktur Keuangan dan Direktur Utama sebelum didistribusikan.'
      );
    }

    const now = new Date().toISOString();
    const mandorNama = String(body.mandor_ditugaskan || proyek.mandor_ditugaskan || '').trim();
    if (!mandorNama) {
      throw new Error('Pilih Mandor yang ditugaskan untuk proyek ini.');
    }
    const rawKaryawan = Array.isArray(body.karyawan_ditugaskan)
      ? body.karyawan_ditugaskan.map((x) => String(x).trim()).filter(Boolean)
      : proyek.karyawan_ditugaskan || [];

    proyek.mandor_ditugaskan = mandorNama;
    proyek.karyawan_ditugaskan = Array.from(new Set(rawKaryawan));
    proyek.distributed_by = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;
    proyek.distributed_at = now;
    proyek.status = 'Berjalan';

    // Opsional penugasan per sub-pekerjaan
    const subAssignments = body.sub_assignments as
      | Record<string, { mandor_nama?: string; karyawan_list?: string[] }>
      | undefined;
    if (subAssignments && typeof subAssignments === 'object') {
      for (const sub of proyek.sub_pekerjaan) {
        const assign = subAssignments[sub.id];
        if (assign) {
          if (assign.mandor_nama !== undefined) {
            sub.mandor_nama = String(assign.mandor_nama).trim() || mandorNama;
            sub.penanggung_jawab = sub.mandor_nama;
          }
          if (Array.isArray(assign.karyawan_list)) {
            sub.karyawan_list = assign.karyawan_list.map((x) => String(x).trim()).filter(Boolean);
          }
          sub.updated_at = now;
          sub.updated_by = currentUser.nama_lengkap;
        }
      }
    } else if (body.apply_to_all_subs) {
      for (const sub of proyek.sub_pekerjaan) {
        sub.mandor_nama = mandorNama;
        sub.updated_at = now;
        sub.updated_by = currentUser.nama_lengkap;
      }
    }

    proyek.progres_total_persen = calcProjectProgress(proyek);
    proyek.updated_at = now;
    await saveProyekListSynced(list, proyek);

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pry-dist-${proyek.id}-${Date.now().toString(36)}`,
        tipe: 'PROYEK_WORKFLOW',
        judul: `Distribusi Mandor · ${proyek.kode_proyek}`,
        pesan: `${currentUser.nama_lengkap} menugaskan Mandor ${mandorNama}${proyek.karyawan_ditugaskan.length > 0 ? ` & ${proyek.karyawan_ditugaskan.length} pekerja` : ''} pada proyek "${proyek.nama_proyek}".`,
        severity: 'info',
        target_roles: ['mandor', 'laden', 'karyawan_lapangan', 'manager_teknik', 'direktur_utama', 'admin_kantor'],
        referensi_id: proyek.id,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Proyek sudah tersimpan di public.proyek
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Proyek',
      proyek.id,
      `Distribusi proyek ${proyek.kode_proyek} ke Mandor ${mandorNama} (${proyek.karyawan_ditugaskan.length} anggota)`
    );
    return proyek as T;
  }

  if (url.startsWith('/api/proyek/') && url.endsWith('/sub') && method === 'POST') {
    const proyekId = url.replace('/api/proyek/', '').replace('/sub', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');
    const namaSub = String(body.nama_sub || '').trim();
    if (!namaSub) throw new Error('Nama sub-pekerjaan wajib diisi.');
    const now = new Date().toISOString();
    const newSub: SubPekerjaan = {
      id: `sub-${newUuid().slice(0, 8)}`,
      proyek_id: proyekId,
      nama_sub: namaSub,
      bobot_persen: Math.max(1, Math.min(100, Number(body.bobot_persen || 10))),
      progres_persen: Math.max(0, Math.min(100, Number(body.progres_persen || 0))),
      anggaran_alokasi: Math.max(0, Number(body.anggaran_alokasi || 0)),
      dana_terpakai: Math.max(0, Number(body.dana_terpakai || 0)),
      penanggung_jawab: String(body.penanggung_jawab || 'Tim Lapangan').trim(),
      catatan_terakhir: String(body.catatan_terakhir || '').trim(),
      updated_at: now,
      updated_by: currentUser.nama_lengkap,
    };
    proyek.sub_pekerjaan.push(newSub);
    proyek.updated_at = now;
    proyek.dana_terpakai = proyek.sub_pekerjaan.reduce((s, x) => s + x.dana_terpakai, 0);
    proyek.progres_total_persen = calcProjectProgress(proyek);
    await saveProyekListSynced(list, proyek);
    return newSub as T;
  }

  if (url.includes('/sub/') && url.startsWith('/api/proyek/') && method === 'PATCH') {
    const parts = url.replace('/api/proyek/', '').split('/sub/');
    const proyekId = parts[0];
    const subId = parts[1];
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Proyek tidak ditemukan.');
    const sub = proyek.sub_pekerjaan.find((s) => s.id === subId);
    if (!sub) throw new Error('Sub-pekerjaan tidak ditemukan.');
    const now = new Date().toISOString();
    if (body.progres_persen !== undefined) {
      sub.progres_persen = Math.max(0, Math.min(100, Number(body.progres_persen)));
    }
    if (body.dana_terpakai !== undefined) {
      sub.dana_terpakai = Math.max(0, Number(body.dana_terpakai));
    }
    if (body.catatan_terakhir !== undefined) {
      sub.catatan_terakhir = String(body.catatan_terakhir).trim();
    }
    if (body.mandor_nama !== undefined) {
      sub.mandor_nama = String(body.mandor_nama).trim();
    }
    sub.updated_at = now;
    sub.updated_by = currentUser.nama_lengkap;
    proyek.updated_at = now;
    proyek.dana_terpakai = proyek.sub_pekerjaan.reduce((s, x) => s + x.dana_terpakai, 0);
    proyek.progres_total_persen = calcProjectProgress(proyek);
    await saveProyekListSynced(list, proyek);
    return sub as T;
  }

  // PENGAJUAN & PEMBELIAN ALAT (KEPALA GUDANG -> DIRKEU / DIRUT)
  if (url === '/api/pengajuan-alat' && method === 'POST') {
    const namaAlat = String(body.nama_alat || '').trim();
    const qty = Math.max(1, Number(body.qty || 1));
    const harga = Math.max(0, Number(body.estimasi_harga_satuan || 0));
    if (!namaAlat) throw new Error('Nama item pengajuan wajib diisi.');
    const list = await loadCloudDoc<PengajuanAlat[]>('pengajuan_alat', createInitialPengajuanAlat);
    const now = new Date().toISOString();
    const kategoriInput = String(body.kategori || 'Beli Alat').trim();
    const kodePrefix = /armada baru|pembelian armada/i.test(kategoriInput)
      ? 'REQ-ARM'
      : /servis|oli|ban|crane|bengkel|kendaraan/i.test(kategoriInput)
      ? 'REQ-SRV'
      : 'REQ-ALT';
    const item: PengajuanAlat = {
      id: `pga-${newUuid().slice(0, 8)}`,
      tanggal: now.slice(0, 10),
      kode_pengajuan: `${kodePrefix}-${String(list.length + 1).padStart(3, '0')}`,
      nama_alat: namaAlat,
      kategori: kategoriInput,
      qty,
      satuan: String(body.satuan || 'Unit').trim(),
      estimasi_harga_satuan: harga,
      total_estimasi: qty * harga,
      proyek_terkait: String(body.proyek_terkait || '-').trim(),
      prioritas: (body.prioritas as PengajuanAlat['prioritas']) || 'Normal',
      keterangan: String(body.keterangan || '').trim(),
      status: 'Menunggu Persetujuan',
      diajukan_oleh: `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`,
      created_at: now,
      updated_at: now,
    };
    list.unshift(item);
    await saveCloudDoc('pengajuan_alat', list);
    await safeUpsertRow(
      ['pengajuan', 'pengajuan_alat'],
      {
        id: toDeterministicUuid(item.id),
        kode_pengajuan: item.kode_pengajuan,
        tanggal: item.tanggal,
        nama_alat: item.nama_alat,
        kategori: item.kategori,
        qty: item.qty,
        satuan: item.satuan,
        estimasi_harga_satuan: item.estimasi_harga_satuan,
        total_estimasi: item.total_estimasi,
        proyek_terkait: item.proyek_terkait,
        prioritas: item.prioritas,
        keterangan: item.keterangan,
        status: item.status,
        diajukan_oleh: item.diajukan_oleh,
        created_at: item.created_at,
        updated_at: item.updated_at,
      },
      'id'
    ).catch(() => null);

    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift({
      id: `notif-pga-${item.id}`,
      tipe: 'PENGAJUAN_ALAT',
      judul: `Pengajuan Baru · ${item.kode_pengajuan}`,
      pesan: `${item.diajukan_oleh} mengajukan ${item.qty} ${item.satuan} ${item.nama_alat} (${item.kategori} · Estimasi Rp ${item.total_estimasi.toLocaleString('id-ID')}).`,
      severity: item.prioritas === 'Kritis' ? 'critical' : 'warning',
      target_roles: ['direktur_utama', 'direktur_keuangan', 'admin_kantor', 'admin_aplikasi'],
      referensi_id: item.id,
      is_read: false,
      created_at: now,
    });
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    await insertAuditLog(
      currentUser,
      'CREATE',
      'Pengajuan',
      item.id,
      `${item.kode_pengajuan} · ${item.kategori}: ${item.nama_alat} (${item.qty} ${item.satuan}) — Rp ${item.total_estimasi.toLocaleString('id-ID')}`
    );
    return item as T;
  }

  if (url.startsWith('/api/pengajuan-alat/') && method === 'PATCH') {
    const id = url.replace('/api/pengajuan-alat/', '');
    const list = await loadCloudDoc<PengajuanAlat[]>('pengajuan_alat', createInitialPengajuanAlat);
    const target = list.find((p) => p.id === id);
    if (!target) throw new Error('Pengajuan tidak ditemukan.');
    const now = new Date().toISOString();
    const prevStatus = target.status;
    if (body.status) {
      target.status = body.status as PengajuanAlat['status'];
    }
    if (body.catatan_keuangan !== undefined) {
      target.catatan_keuangan = String(body.catatan_keuangan).trim();
    }
    target.disetujui_oleh = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;
    target.updated_at = now;

    // Auto-Sync Real-Time ke log Pengeluaran & saldo kas saat disetujui Direktur Keuangan / Direktur Utama / Admin Aplikasi
    let syncedExpenseStatus: 'Dibayar' | 'Disetujui' | null = null;
    const isNowApproved =
      target.status === 'Disetujui Direktur' || target.status === 'Disetujui Keuangan';
    const wasAlreadyApprovedOrSynced =
      prevStatus === 'Disetujui Direktur' ||
      prevStatus === 'Disetujui Keuangan' ||
      prevStatus === 'Dibeli';

    if (isNowApproved && !wasAlreadyApprovedOrSynced && Boolean(body.auto_sync_expense !== false)) {
      const combinedText = `${target.kategori} ${target.nama_alat} ${target.keterangan}`.toLowerCase();
      const autoKategori =
        /pembelian armada|beli armada|armada baru|unit baru|beli truk|beli mobil|truk baru|mobil baru|pick up baru|innova baru|pengadaan armada|pengadaan kendaraan/.test(
          combinedText
        )
          ? 'Pembelian Armada'
          : /servis|service|ganti oli|oli mesin|oli gardan|ganti ban|ban baru|crane|bengkel|perbaikan kendaraan|perbaikan armada|armada|kendaraan|truk|mobil/.test(
              combinedText
            )
          ? 'Servis Kendaraan'
          : 'Beli Alat';

      const nominal = Math.max(0, Number(target.total_estimasi) || 0);
      const uraian = `${target.kode_pengajuan} · ${target.nama_alat} (${target.qty} ${target.satuan})${target.keterangan ? ` — ${target.keterangan}` : ''}`;
      const keteranganText = uraian.trim() || `${target.nama_alat || 'Pengajuan disetujui'}`;
      const lokasiProyek = target.proyek_terkait || 'Operasional Gudang';
      const todayStr = now.slice(0, 10);
      const expId = newUuid();

      let chosenRekId = body.rekening_id ? String(body.rekening_id) : '';
      if (!chosenRekId && nominal > 0) {
        const { data: rekRows, error: rekErr } = await sb
          .from('rekening')
          .select('id, saldo_berjalan')
          .order('saldo_berjalan', { ascending: false });
        if (rekErr) {
          throw new Error(`Gagal membaca daftar rekening: ${rekErr.message}`);
        }
        const sufficient = (rekRows || []).find(
          (r) => Number(r.saldo_berjalan || 0) >= nominal
        );
        if (sufficient?.id) {
          chosenRekId = String(sufficient.id);
        } else if ((rekRows || []).length > 0) {
          const maxSaldo = Number(rekRows?.[0]?.saldo_berjalan || 0);
          throw new Error(
            `Saldo rekening tidak mencukupi (tertinggi Rp ${maxSaldo.toLocaleString('id-ID')}) untuk menyetujui (ACC) ${target.nama_alat} sebesar Rp ${nominal.toLocaleString('id-ID')}.`
          );
        }
      }

      let paidSuccessfully = false;
      const expPayload: Record<string, unknown> = {
        id: expId,
        tanggal: todayStr,
        kategori: autoKategori,
        uraian: keteranganText,
        keterangan: keteranganText,
        lokasi_proyek: lokasiProyek,
        nominal,
        status: 'Disetujui',
        catatan_approval:
          target.catatan_keuangan ||
          `Disetujui (ACC) oleh ${ROLE_LABELS[currentUser.role]}`,
        created_by: toNullableUuid(currentUser.id),
        approved_by: toNullableUuid(currentUser.id),
        approved_at: now,
        created_at: now,
      };

      const savedExp = await safeInsertRow(['pengeluaran'], expPayload);
      const realExpId = String(savedExp?.id || expId);

      if (chosenRekId && nominal > 0) {
        await recordSupabaseCashFlow({
          tanggal: todayStr,
          rekening_id: chosenRekId,
          tipe: 'KELUAR',
          kategori: autoKategori,
          nominal,
          keterangan: `${keteranganText} (${lokasiProyek})`,
          referensi_modul: 'Pengeluaran',
          referensi_id: realExpId,
          user: currentUser,
        });
        await safeUpdateRow(['pengeluaran'], 'id', realExpId, {
          status: 'Dibayar',
          rekening_id: chosenRekId,
          paid_at: now,
        });
        target.rekening_id = chosenRekId;
        paidSuccessfully = true;
      }

      syncedExpenseStatus = paidSuccessfully ? 'Dibayar' : 'Disetujui';
      await insertAuditLog(
        currentUser,
        paidSuccessfully ? 'PAY' : 'CREATE',
        'Pengeluaran',
        realExpId,
        `Auto-sinkron ACC ${target.kode_pengajuan} (${autoKategori}): ${target.nama_alat} — Rp ${nominal.toLocaleString('id-ID')}${paidSuccessfully ? ' (saldo kas terpotong otomatis)' : ' (menunggu pembayaran)'}`
      );
    }

    await saveCloudDoc('pengajuan_alat', list);
    await safeUpsertRow(
      ['pengajuan', 'pengajuan_alat'],
      {
        id: toDeterministicUuid(target.id),
        kode_pengajuan: target.kode_pengajuan,
        tanggal: target.tanggal,
        nama_alat: target.nama_alat,
        kategori: target.kategori,
        qty: target.qty,
        satuan: target.satuan,
        estimasi_harga_satuan: target.estimasi_harga_satuan,
        total_estimasi: target.total_estimasi,
        proyek_terkait: target.proyek_terkait,
        prioritas: target.prioritas,
        keterangan: target.keterangan,
        status: target.status,
        catatan_keuangan: target.catatan_keuangan || null,
        disetujui_oleh: target.disetujui_oleh || null,
        rekening_id: target.rekening_id || null,
        updated_at: target.updated_at,
      },
      'id'
    ).catch(() => null);

    const auditAction: AuditAction =
      target.status === 'Ditolak'
        ? 'REJECT'
        : target.status === 'Disetujui Direktur' || target.status === 'Disetujui Keuangan'
        ? 'APPROVE'
        : target.status === 'Dibeli'
        ? 'PAY'
        : 'UPDATE';
    await insertAuditLog(
      currentUser,
      auditAction,
      'Pengajuan',
      target.id,
      `${target.kode_pengajuan} · ${target.nama_alat} (${prevStatus} → ${target.status}) — Rp ${(Number(target.total_estimasi) || 0).toLocaleString('id-ID')}`
    );
    return {
      ...target,
      synced_expense_status: syncedExpenseStatus,
    } as T;
  }

  // INVENTARIS & PEMELIHARAAN FASILITAS (STAF GUDANG)
  if (url === '/api/inventaris-fasilitas' && method === 'POST') {
    const namaItem = String(body.nama_item || '').trim();
    if (!namaItem) throw new Error('Nama fasilitas/alat wajib diisi.');
    const list = await loadCloudDoc<InventarisFasilitas[]>(
      'inventaris_fasilitas',
      createInitialInventarisFasilitas
    );
    const now = new Date().toISOString();
    const item: InventarisFasilitas = {
      id: `inv-${newUuid().slice(0, 8)}`,
      kode_inventaris: String(body.kode_inventaris || `FAS-${String(list.length + 1).padStart(3, '0')}`).trim().toUpperCase(),
      nama_item: namaItem,
      kategori: (body.kategori as InventarisFasilitas['kategori']) || 'Alat Kerja',
      lokasi: String(body.lokasi || 'Gudang Utama').trim(),
      jumlah: Math.max(1, Number(body.jumlah || 1)),
      kondisi: (body.kondisi as InventarisFasilitas['kondisi']) || 'Baik',
      jadwal_cek_berikutnya: String(body.jadwal_cek_berikutnya || now.slice(0, 10)),
      terakhir_dicek: now.slice(0, 10),
      catatan: String(body.catatan || '').trim(),
      petugas: `${currentUser.nama_lengkap}`,
      updated_at: now,
    };
    list.unshift(item);
    await saveCloudDoc('inventaris_fasilitas', list);
    return item as T;
  }

  if (url.startsWith('/api/inventaris-fasilitas/') && method === 'PATCH') {
    const id = url.replace('/api/inventaris-fasilitas/', '');
    const list = await loadCloudDoc<InventarisFasilitas[]>(
      'inventaris_fasilitas',
      createInitialInventarisFasilitas
    );
    const now = new Date().toISOString();
    let target = list.find((i) => i.id === id);
    if (!target) {
      // Cek juga jika item berasal dari tabel public.gudang_alat
      const gudangRows = await safeSelectOptionalTable('gudang_alat');
      const g = gudangRows.find((r) => String(r.id || '') === id);
      if (g) {
        target = {
          id,
          kode_inventaris: String(g.kode_inventaris || g.kode || `FAS-${id.slice(0, 6).toUpperCase()}`),
          nama_item: String(g.nama_item || g.nama_alat || g.nama || 'Alat Gudang'),
          kategori: (String(g.kategori || 'Alat Kerja') as InventarisFasilitas['kategori']),
          lokasi: String(g.lokasi || g.lokasi_gudang || 'Gudang Utama'),
          jumlah: Math.max(0, Number(g.jumlah ?? g.qty ?? 1)),
          kondisi: (String(g.kondisi || 'Baik') as InventarisFasilitas['kondisi']),
          jadwal_cek_berikutnya: String(g.jadwal_cek_berikutnya || now.slice(0, 10)),
          terakhir_dicek: now.slice(0, 10),
          catatan: String(g.catatan || ''),
          petugas: currentUser.nama_lengkap,
          updated_at: now,
        };
        list.unshift(target);
      }
    }
    if (!target) throw new Error('Data inventaris tidak ditemukan.');
    if (body.kondisi) target.kondisi = body.kondisi as InventarisFasilitas['kondisi'];
    if (body.jumlah !== undefined) target.jumlah = Math.max(0, Number(body.jumlah) || 0);
    if (body.catatan !== undefined) target.catatan = String(body.catatan).trim();
    if (body.jadwal_cek_berikutnya) target.jadwal_cek_berikutnya = String(body.jadwal_cek_berikutnya);
    target.terakhir_dicek = now.slice(0, 10);
    target.petugas = currentUser.nama_lengkap;
    target.updated_at = now;
    await saveCloudDoc('inventaris_fasilitas', list);
    try {
      await safeUpdateRow(['gudang_alat'], 'id', id, {
        kondisi: target.kondisi,
        jumlah: target.jumlah,
        terakhir_dicek: target.terakhir_dicek,
        petugas: target.petugas,
        updated_at: now,
      });
    } catch {
      // Abaikan jika tabel public.gudang_alat belum tersedia
    }
    return target as T;
  }

  // ROTASI MANDOR DINAMIS (TIM 8 ORANG + AUTO-SYNC ROLE PROFILES)
  if (url === '/api/rotasi-mandor' && method === 'POST') {
    if (
      currentUser.role !== 'staf_teknik' &&
      currentUser.role !== 'admin_aplikasi' &&
      currentUser.role !== 'admin_kantor'
    ) {
      throw new Error('Hanya Staf Teknik, Admin Kantor, atau Admin Aplikasi yang dapat merotasi Mandor.');
    }
    const targetAnggotaId = String(body.anggota_id || '');
    const catatan = String(body.catatan || '').trim() || 'Rotasi mandor harian.';
    const state = await loadCloudDoc<RotasiMandorState>('rotasi_mandor', createInitialRotasiMandor);
    const nextMandor = state.anggota.find((a) => a.id === targetAnggotaId);
    if (!nextMandor) throw new Error('Anggota tim tidak ditemukan.');
    const prevMandor = state.anggota.find((a) => a.is_mandor_aktif);
    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    state.anggota = state.anggota.map((a) => ({
      ...a,
      is_mandor_aktif: a.id === nextMandor.id,
      peran_hari_ini:
        a.id === nextMandor.id
          ? 'mandor'
          : a.id === prevMandor?.id
            ? a.peran_normal
            : a.peran_hari_ini || a.peran_normal,
      tanggal_ditunjuk: a.id === nextMandor.id ? today : a.tanggal_ditunjuk,
    }));

    if (!state.penugasan_harian) state.penugasan_harian = {};
    const nowSource: PenugasanHarianEntry['source'] =
      currentUser.role === 'admin_aplikasi'
        ? 'admin_aplikasi'
        : currentUser.role === 'staf_teknik'
          ? 'staf_teknik'
          : 'admin_kantor';
    const nextEmailKey = (nextMandor.email || nextMandor.nama).trim().toLowerCase();
    state.penugasan_harian[nextEmailKey] = {
      key: nextEmailKey,
      email: nextMandor.email,
      profile_id: nextMandor.profile_id,
      anggota_id: nextMandor.id,
      nama: nextMandor.nama,
      peran_hari_ini: 'mandor',
      tanggal: today,
      updated_at: now,
      updated_by: `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`,
      source: nowSource,
    };
    if (prevMandor && prevMandor.id !== nextMandor.id) {
      const prevEmailKey = (prevMandor.email || prevMandor.nama).trim().toLowerCase();
      state.penugasan_harian[prevEmailKey] = {
        key: prevEmailKey,
        email: prevMandor.email,
        profile_id: prevMandor.profile_id,
        anggota_id: prevMandor.id,
        nama: prevMandor.nama,
        peran_hari_ini: prevMandor.peran_normal,
        tanggal: today,
        updated_at: now,
        updated_by: `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`,
        source: nowSource,
      };
    }

    state.riwayat.unshift({
      id: `rot-${newUuid().slice(0, 8)}`,
      tanggal: today,
      nama_tim: state.nama_tim,
      mandor_baru_nama: nextMandor.nama,
      mandor_sebelumnya_nama: prevMandor?.nama || '-',
      ditunjuk_oleh: `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`,
      catatan,
      created_at: now,
    });
    state.updated_at = now;
    await saveCloudDoc('rotasi_mandor', state);

    // Sinkronkan peran_hari_ini di tabel profiles Supabase agar dashboard pekerja berubah real-time
    try {
      const profiles = await fetchOrderedProfiles();
      if (prevMandor && prevMandor.id !== nextMandor.id) {
        const prevProf = profiles.find(
          (p) =>
            String(p.email || '').toLowerCase() === prevMandor.email.toLowerCase() ||
            String(p.nama_lengkap || '').toLowerCase() === prevMandor.nama.toLowerCase()
        );
        if (prevProf?.id) {
          await safeUpdateRow(['profiles'], 'id', String(prevProf.id), {
            peran_hari_ini: prevMandor.peran_normal,
          });
        }
      }
      const nextProf = profiles.find(
        (p) =>
          String(p.email || '').toLowerCase() === nextMandor.email.toLowerCase() ||
          String(p.nama_lengkap || '').toLowerCase() === nextMandor.nama.toLowerCase()
      );
      if (nextProf?.id) {
        await safeUpdateRow(['profiles'], 'id', String(nextProf.id), {
          peran_hari_ini: 'mandor',
        });
      }
    } catch {
      // Tetap lanjut jika kolom peran_hari_ini belum ada di tabel profiles Supabase
    }

    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift({
      id: `notif-rot-${Date.now()}`,
      tipe: 'ROTASI_MANDOR',
      judul: `Rotasi Mandor Aktif · ${nextMandor.nama}`,
      pesan: `${nextMandor.nama} ditunjuk sebagai Mandor aktif hari ini menggantikan ${prevMandor?.nama || '-'}. ${catatan}`,
      severity: 'info',
      target_roles: ['direktur_utama', 'manager_teknik', 'staf_teknik', 'mandor', 'admin_kantor'],
      is_read: false,
      created_at: now,
    });
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));

    return state as T;
  }

  // PENUGASAN HARIAN DINAMIS PERAN PEKERJA LAPANGAN (STAF TEKNIK / ADMIN KANTOR / SELF-ASSIGN)
  if (url === '/api/penugasan-harian' && method === 'POST') {
    const nextRole = normalizeDailyFieldRole(body.peran_hari_ini);
    if (!nextRole) {
      throw new Error('Peran harian tidak valid. Pilih: karyawan_lapangan, mandor, laden, atau driver.');
    }

    const mode = body.mode === 'self_assign' ? 'self_assign' : 'assign';
    const state = await loadCloudDoc<RotasiMandorState>('rotasi_mandor', createInitialRotasiMandor);
    if (!state.penugasan_harian) state.penugasan_harian = {};
    const selfEmailKey = (currentUser.email || currentUser.id).trim().toLowerCase();
    const isActiveDailyMandor =
      state.penugasan_harian[selfEmailKey]?.peran_hari_ini === 'mandor' ||
      (state.anggota || []).some(
        (a) =>
          (a.is_mandor_aktif || a.peran_hari_ini === 'mandor') &&
          ((Boolean(a.profile_id) && a.profile_id === currentUser.id) ||
            a.email.trim().toLowerCase() === selfEmailKey)
      );
    const isManager =
      currentUser.role === 'admin_aplikasi' ||
      currentUser.role === 'staf_teknik' ||
      currentUser.role === 'admin_kantor' ||
      currentUser.role === 'mandor' ||
      isActiveDailyMandor;

    if (mode === 'assign' && !isManager) {
      throw new Error('Hanya Admin Aplikasi, Staf Teknik, Admin Kantor, atau Mandor Aktif yang dapat mengatur penugasan harian tim.');
    }

    const targetEmail = String(
      mode === 'self_assign' ? currentUser.email : body.email || ''
    ).trim();
    const targetProfileId = String(
      mode === 'self_assign' ? currentUser.id : body.profile_id || ''
    ).trim();
    const targetAnggotaId = String(body.anggota_id || '').trim();
    const targetNama = String(
      mode === 'self_assign' ? currentUser.nama_lengkap : body.nama || targetEmail || 'Pekerja Lapangan'
    ).trim();
    const catatan = String(body.catatan || '').trim();
    const key = (targetEmail || targetProfileId || targetNama).trim().toLowerCase();

    if (!key) {
      throw new Error('Identitas pekerja lapangan wajib diisi.');
    }

    const { tanggal: today } = getWibNow();
    const now = new Date().toISOString();

    const prevEntry = state.penugasan_harian[key];
    const source: PenugasanHarianEntry['source'] =
      mode === 'self_assign'
        ? 'self_assign'
        : currentUser.role === 'admin_aplikasi'
          ? 'admin_aplikasi'
          : currentUser.role === 'staf_teknik'
            ? 'staf_teknik'
            : currentUser.role === 'admin_kantor'
              ? 'admin_kantor'
              : 'mandor';

    const entry: PenugasanHarianEntry = {
      key,
      email: targetEmail || key,
      profile_id: targetProfileId || prevEntry?.profile_id,
      anggota_id: targetAnggotaId || prevEntry?.anggota_id,
      nama: targetNama,
      peran_hari_ini: nextRole,
      tanggal: today,
      updated_at: now,
      updated_by: `${currentUser.nama_lengkap} (${mode === 'self_assign' ? 'Self-Assign' : ROLE_LABELS[currentUser.role]})`,
      source,
    };

    state.penugasan_harian[key] = entry;
    state.anggota = (state.anggota || []).map((a) => {
      const aKey = (a.email || a.nama).trim().toLowerCase();
      const matched =
        (Boolean(targetAnggotaId) && a.id === targetAnggotaId) ||
        (Boolean(targetProfileId) && a.profile_id === targetProfileId) ||
        aKey === key ||
        a.nama.trim().toLowerCase() === targetNama.toLowerCase();
      if (!matched) return a;
      entry.anggota_id = a.id;
      return {
        ...a,
        peran_hari_ini: nextRole,
        is_mandor_aktif: nextRole === 'mandor',
        tanggal_ditunjuk: nextRole === 'mandor' ? today : a.tanggal_ditunjuk,
      };
    });

    state.riwayat.unshift({
      id: `rot-${newUuid().slice(0, 8)}`,
      tanggal: today,
      nama_tim: state.nama_tim,
      mandor_baru_nama: `${targetNama} → ${DAILY_FIELD_ROLE_LABELS[nextRole]}`,
      mandor_sebelumnya_nama: prevEntry
        ? DAILY_FIELD_ROLE_LABELS[prevEntry.peran_hari_ini]
        : 'Tugas Awal',
      ditunjuk_oleh: entry.updated_by,
      catatan:
        catatan ||
        (mode === 'self_assign'
          ? 'Penyesuaian tugas lapangan saat Absen Masuk'
          : `Penugasan harian diubah menjadi ${DAILY_FIELD_ROLE_LABELS[nextRole]}`),
      created_at: now,
    });
    state.updated_at = now;
    await saveCloudDoc('rotasi_mandor', state);

    // Best-effort sinkron ke kolom peran_hari_ini pada tabel profiles & tim_lapangan Supabase
    try {
      const profiles = await fetchOrderedProfiles();
      const matchedProf = profiles.find(
        (p) =>
          (Boolean(targetProfileId) && String(p.id) === targetProfileId) ||
          (Boolean(targetEmail) && String(p.email || '').trim().toLowerCase() === targetEmail.toLowerCase()) ||
          String(p.nama_lengkap || '').trim().toLowerCase() === targetNama.toLowerCase()
      );
      if (matchedProf?.id) {
        await safeUpdateRow(['profiles'], 'id', String(matchedProf.id), {
          peran_hari_ini: nextRole,
        });
      }
      if (targetAnggotaId) {
        await safeUpdateRow(['tim_lapangan'], 'id', targetAnggotaId, {
          peran_hari_ini: nextRole,
          is_mandor_aktif: nextRole === 'mandor',
          tanggal_ditunjuk: nextRole === 'mandor' ? today : undefined,
        });
      }
    } catch {
      // Tetap lanjut jika kolom peran_hari_ini / tim_lapangan belum tersedia di Supabase
    }

    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift({
      id: `notif-task-${Date.now()}`,
      tipe: 'ROTASI_MANDOR',
      judul: `Tugas Harian · ${targetNama}: ${DAILY_FIELD_ROLE_LABELS[nextRole]}`,
      pesan:
        mode === 'self_assign'
          ? `${targetNama} menyesuaikan peran tugas hari ini menjadi ${DAILY_FIELD_ROLE_LABELS[nextRole]}.`
          : `${currentUser.nama_lengkap} menugaskan ${targetNama} sebagai ${DAILY_FIELD_ROLE_LABELS[nextRole]} hari ini.`,
      severity: 'info',
      target_roles: ['direktur_utama', 'manager_teknik', 'staf_teknik', 'admin_kantor', 'mandor'],
      is_read: false,
      created_at: now,
    });
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));

    try {
      await insertAuditLog(
        currentUser,
        'UPDATE',
        'Rotasi Peran Harian',
        entry.profile_id || entry.anggota_id || key,
        `${targetNama} ditetapkan sebagai ${DAILY_FIELD_ROLE_LABELS[nextRole]} (${mode === 'self_assign' ? 'Self-Assign' : ROLE_LABELS[currentUser.role]})`
      );
    } catch {
      // Abaikan jika log audit gagal
    }

    return { entry, rotasi_mandor: state } as T;
  }

  // LAPORAN PROGRES LAPANGAN MANDOR (REAL-TIME -> STAF TEKNIK & MANAGER TEKNIK + UPDATE PROYEK)
  if (url === '/api/laporan-laden' && method === 'POST') {
    const effectiveRole = currentUser.peran_hari_ini || currentUser.role;
    const canReport =
      isFullAccessRole(currentUser.role) ||
      ['manager_teknik', 'staf_teknik', 'mandor'].includes(currentUser.role) ||
      effectiveRole === 'mandor';
    if (!canReport) {
      throw new Error(
        'Pelaporan progres pekerjaan & persentase dilakukan oleh Mandor (atau Staf Teknik / Manager Teknik).'
      );
    }
    const proyekId = String(body.proyek_id || '');
    const subId = String(body.sub_pekerjaan_id || '');
    const progres = Math.max(0, Math.min(100, Number(body.progres_persen || 0)));
    const catatan = String(body.catatan || '').trim();
    if (!proyekId || !subId || !catatan) {
      throw new Error('Pilih proyek, sub-pekerjaan, dan isi catatan progres lapangan.');
    }

    const proyekList = await loadAllProyekUnified();
    const proyek = proyekList.find((p) => p.id === proyekId);
    const sub = proyek?.sub_pekerjaan.find((s) => s.id === subId);
    const now = new Date().toISOString();
    const { tanggal, jam } = getWibNow();

    const report: LaporanLaden = {
      id: `lpl-${newUuid().slice(0, 8)}`,
      tanggal,
      waktu: `${jam.slice(0, 5)} WIB`,
      proyek_id: proyekId,
      nama_proyek: proyek?.nama_proyek || 'Proyek PT SMSI',
      sub_pekerjaan_id: subId,
      nama_sub: sub?.nama_sub || 'Sub-Pekerjaan',
      progres_persen: progres,
      catatan,
      foto_url: body.foto_url ? String(body.foto_url) : undefined,
      pelapor_nama: currentUser.nama_lengkap,
      pelapor_role: currentUser.role,
      created_at: now,
    };

    const reports = await loadCloudDoc<LaporanLaden[]>('laporan_laden', createInitialLaporanLaden);
    reports.unshift(report);
    await saveCloudDoc('laporan_laden', reports.slice(0, 120));

    // Sinkronkan persentase progres langsung ke Sub-Pekerjaan & hitung ulang progres tertimbang Proyek
    if (proyek && sub) {
      sub.progres_persen = progres;
      sub.catatan_terakhir = catatan;
      sub.updated_at = now;
      sub.updated_by = currentUser.nama_lengkap;
      proyek.progres_total_persen = calcProjectProgress(proyek);
      proyek.updated_at = now;
      await saveProyekListSynced(proyekList, proyek);
    }

    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift({
      id: `notif-lpl-${report.id}`,
      tipe: 'PROGRES_LAPANGAN',
      judul: `Laporan Progres ${progres}% · ${report.nama_sub}`,
      pesan: `${report.pelapor_nama} (${report.nama_proyek}): ${catatan}`,
      severity: 'info',
      target_roles: ['admin_aplikasi', 'direktur_utama', 'direktur_keuangan', 'manager_teknik', 'staf_teknik', 'mandor', 'admin_kantor'],
      referensi_id: report.id,
      is_read: false,
      created_at: now,
    });
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));

    return report as T;
  }

  // UPDATE PROGRES PEKERJAAN LANGSUNG (0%, 25%, 50%, 75%, 100%) + FOTO BUKTI + KONFIRMASI SELESAI MANAGER TEKNIK
  if (url.startsWith('/api/proyek/') && url.endsWith('/progres') && method === 'POST') {
    const effectiveRole = currentUser.peran_hari_ini || currentUser.role;
    const canUpdate =
      isFullAccessRole(currentUser.role) ||
      ['manager_teknik', 'staf_teknik', 'mandor'].includes(currentUser.role) ||
      effectiveRole === 'mandor';
    if (!canUpdate) {
      throw new Error(
        'Hanya Mandor, Staf Teknik, Manager Teknik, atau Admin Aplikasi yang dapat memperbarui progres pekerjaan.'
      );
    }

    const proyekId = url.replace('/api/proyek/', '').replace('/progres', '');
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) throw new Error('Pekerjaan tidak ditemukan.');

    const confirmSelesai = Boolean(body.confirm_selesai);
    if (confirmSelesai && currentUser.role !== 'manager_teknik' && !isFullAccessRole(currentUser.role)) {
      throw new Error('Hanya Manager Teknik atau Admin Aplikasi yang dapat mengonfirmasi pekerjaan Selesai.');
    }

    const progres = confirmSelesai
      ? 100
      : Math.max(0, Math.min(100, Math.round(Number(body.progres_persen ?? 0))));
    const catatan =
      String(body.catatan || '').trim() ||
      (confirmSelesai
        ? 'Dikonfirmasi Selesai 100% oleh Manager Teknik.'
        : `Update progres lapangan menjadi ${progres}%.`);
    const now = new Date().toISOString();
    const { tanggal, jam } = getWibNow();
    const waktuStr = `${jam.slice(0, 5)} WIB`;
    const mandorPelapor = String(
      body.mandor_nama ||
        (currentUser.role === 'mandor' || effectiveRole === 'mandor'
          ? currentUser.nama_lengkap
          : proyek.mandor_pelapor || proyek.mandor_ditugaskan || currentUser.nama_lengkap)
    ).trim();

    proyek.progres_total_persen = progres;
    proyek.progres_persen = progres;
    proyek.catatan_progres_terakhir = catatan;
    if (!confirmSelesai) {
      proyek.mandor_pelapor = mandorPelapor;
    } else if (!proyek.mandor_pelapor) {
      proyek.mandor_pelapor = proyek.mandor_ditugaskan || mandorPelapor;
    }

    const autoCompleted = confirmSelesai || progres >= 100;
    if (autoCompleted) {
      proyek.status = 'Selesai';
      proyek.progres_total_persen = 100;
      proyek.progres_persen = 100;
      proyek.dikonfirmasi_selesai_at = now;
      proyek.dikonfirmasi_selesai_by = confirmSelesai
        ? currentUser.nama_lengkap
        : `${mandorPelapor} (Mandor · 100%)`;
    } else if (proyek.status !== 'Selesai' && progres > 0) {
      proyek.status = 'Berjalan';
    }
    proyek.updated_at = now;
    const savedProyek = (await saveProyekListSynced(list, proyek)) || proyek;
    if (autoCompleted) {
      await archiveCompletedProyek(savedProyek);
    }

    const logId = newUuid();
    const report: LaporanLaden = {
      id: logId,
      tanggal,
      waktu: waktuStr,
      proyek_id: savedProyek.id,
      nama_proyek: savedProyek.nama_pelanggan || savedProyek.nama_proyek,
      sub_pekerjaan_id: 'umum',
      nama_sub: savedProyek.jenis_pekerjaan || savedProyek.nama_proyek,
      progres_persen: progres,
      catatan,
      foto_url: body.foto_url ? String(body.foto_url) : undefined,
      pelapor_nama: currentUser.nama_lengkap,
      pelapor_role: currentUser.role,
      created_at: now,
    };

    const reports = await loadCloudDoc<LaporanLaden[]>('laporan_laden', createInitialLaporanLaden);
    reports.unshift(report);
    await saveCloudDoc('laporan_laden', reports.slice(0, 180));

    // Best-effort simpan langsung ke tabel public.log_progres_pekerjaan Supabase
    try {
      await safeInsertRow(['log_progres_pekerjaan'], {
        id: logId,
        proyek_id: savedProyek.id,
        kode_proyek: savedProyek.kode_proyek,
        nama_proyek: savedProyek.nama_pelanggan || savedProyek.nama_proyek,
        tanggal: report.tanggal,
        waktu: report.waktu,
        progres_persen: progres,
        catatan,
        foto_url: report.foto_url || null,
        mandor_nama: savedProyek.mandor_pelapor || mandorPelapor,
        pelapor_nama: currentUser.nama_lengkap,
        pelapor_role: currentUser.role,
        created_at: now,
      });
    } catch {
      // Tetap aman karena sudah tersimpan di doc:laporan_laden dan public.proyek
    }

    // Best-effort simpan juga ke tabel public.operasional_lapangan bila tersedia
    try {
      await safeInsertRow(['operasional_lapangan'], {
        id: toDeterministicUuid(`op-${logId}`),
        tanggal: report.tanggal,
        waktu: report.waktu,
        jenis_laporan: 'PROGRES',
        proyek_id: report.proyek_id,
        nama_proyek: report.nama_proyek,
        progres_persen: report.progres_persen,
        catatan: report.catatan,
        foto_url: report.foto_url || null,
        pelapor_nama: report.pelapor_nama,
        pelapor_role: report.pelapor_role,
        created_at: now,
      });
    } catch {
      // Sudah tersimpan permanen di log_progres_pekerjaan, doc:laporan_laden, dan public.proyek
    }

    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-prog-${logId.slice(0, 12)}`,
        tipe: 'PROGRES_LAPANGAN',
        judul:
          confirmSelesai || progres >= 100
            ? `Pekerjaan Selesai 100% · ${savedProyek.kode_proyek}`
            : `Laporan Progres Mandor ${progres}% · ${savedProyek.kode_proyek}`,
        pesan:
          confirmSelesai || progres >= 100
            ? `${currentUser.nama_lengkap} melaporkan "${savedProyek.nama_pelanggan || savedProyek.nama_proyek}" selesai 100% (${catatan}). Otomatis masuk ke Log Pekerjaan Selesai Admin Kantor.`
            : `${currentUser.nama_lengkap} (${savedProyek.nama_pelanggan || savedProyek.nama_proyek}): ${catatan}`,
        severity: 'info',
        target_roles: [
          'admin_aplikasi',
          'direktur_utama',
          'direktur_keuangan',
          'manager_teknik',
          'staf_teknik',
          'mandor',
          'admin_kantor',
        ],
        referensi_id: savedProyek.id,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Jangan batalkan update progres jika notifikasi gagal
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Proyek',
      savedProyek.id,
      confirmSelesai || progres >= 100
        ? `Pekerjaan Selesai 100% ${savedProyek.kode_proyek} oleh ${currentUser.nama_lengkap}`
        : `Laporan progres ${progres}% pekerjaan ${savedProyek.kode_proyek} oleh ${currentUser.nama_lengkap}: ${catatan}`
    );

    return { proyek: savedProyek, laporan: report } as T;
  }

  // HAPUS PEKERJAAN YANG SUDAH SELESAI 100% DARI DAFTAR AKTIF (MANAGER TEKNIK & STAF TEKNIK) — ARSIP LOG ADMIN KANTOR TETAP AMAN
  if (url.startsWith('/api/proyek/') && method === 'DELETE') {
    const canDelete =
      isFullAccessRole(currentUser.role) ||
      currentUser.role === 'manager_teknik' ||
      currentUser.role === 'staf_teknik';
    if (!canDelete) {
      throw new Error(
        'Hanya Manager Teknik, Staf Teknik, atau Admin Aplikasi yang dapat menghapus pekerjaan selesai.'
      );
    }
    const proyekId = url.replace('/api/proyek/', '').trim();
    const list = await loadAllProyekUnified();
    const proyek = list.find((p) => p.id === proyekId);
    if (!proyek) {
      throw new Error('Pekerjaan tidak ditemukan atau sudah dihapus.');
    }
    const pct = Math.max(
      Number(proyek.progres_persen ?? 0),
      Number(proyek.progres_total_persen ?? 0),
      calcProjectProgress(proyek)
    );
    if (proyek.status !== 'Selesai' && pct < 100 && !isFullAccessRole(currentUser.role)) {
      throw new Error('Hanya pekerjaan yang sudah mencapai progres 100% yang dapat dihapus dari daftar aktif.');
    }

    // Pastikan arsip Log Pekerjaan Selesai Admin Kantor tetap tersimpan permanen
    await archiveCompletedProyek(proyek);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ptsmsi-local-proyek-write'));
    }

    try {
      const subTable = await resolveTable(['sub_pekerjaan', 'proyek_sub_pekerjaan']);
      await sb.from(subTable).delete().eq('proyek_id', proyek.id);
    } catch {
      // Abaikan jika tabel sub_pekerjaan tidak ada
    }

    try {
      const proyekTable = await resolveTable(['proyek']);
      await sb.from(proyekTable).delete().eq('id', proyek.id);
    } catch (delErr) {
      console.warn('[PT SMSI] Gagal menghapus baris public.proyek:', delErr);
    }

    const remaining = list.filter((p) => p.id !== proyek.id);
    await saveCloudDoc('proyek', remaining).catch(() => null);

    await insertAuditLog(
      currentUser,
      'DELETE',
      'Proyek',
      proyek.id,
      `Hapus pekerjaan selesai 100% "${proyek.nama_pelanggan || proyek.nama_proyek}" (${proyek.kode_proyek}) dari daftar aktif — arsip tetap tersimpan di Log Admin Kantor`
    );

    return { deleted: true, id: proyek.id, archived: true } as T;
  }

  // LAPORAN PERSIAPAN KEBERANGKATAN (LADEN -> ROTASI TIM STAF/MANAGER TEKNIK + KURANGI STOK GUDANG + REKAP ADMIN KANTOR)
  if (url === '/api/persiapan-keberangkatan' && method === 'POST') {
    const proyekId = String(body.proyek_id || '').trim();
    const namaProyek = String(body.nama_proyek || '').trim();
    const mandorNama = String(body.mandor_nama || '').trim();
    const driverNama = String(body.driver_nama || '').trim();
    const ladenNama = String(body.laden_nama || currentUser.nama_lengkap).trim();
    const namaArmada = String(body.nama_armada || '').trim();
    if (!proyekId || !namaProyek || !mandorNama || !driverNama) {
      throw new Error('Pilih pekerjaan tujuan, Mandor, dan Driver terlebih dahulu.');
    }

    const rawKaryawan = Array.isArray(body.karyawan_list) ? body.karyawan_list : [];
    const karyawanList = rawKaryawan.map((v) => String(v || '').trim()).filter(Boolean);
    const materialList = Array.isArray(body.material_list)
      ? (body.material_list as PersiapanKeberangkatanItem[]).filter((m) => m && m.nama)
      : [];
    const alatList = Array.isArray(body.alat_list)
      ? (body.alat_list as PersiapanKeberangkatanItem[]).filter((a) => a && a.nama)
      : [];

    const now = new Date().toISOString();
    const { tanggal, jam } = getWibNow();
    const entry: PersiapanKeberangkatan = {
      id: `pkb-${newUuid().slice(0, 8)}`,
      tanggal,
      waktu: `${jam.slice(0, 5)} WIB`,
      proyek_id: proyekId,
      nama_proyek: namaProyek,
      pemberi_kerja: body.pemberi_kerja ? String(body.pemberi_kerja) : undefined,
      mandor_nama: mandorNama,
      driver_nama: driverNama,
      laden_nama: ladenNama,
      armada_id: body.armada_id ? String(body.armada_id) : undefined,
      nama_armada: namaArmada || '-',
      karyawan_list: karyawanList,
      material_list: materialList,
      alat_list: alatList,
      catatan: String(body.catatan || '').trim(),
      pelapor_nama: currentUser.nama_lengkap,
      pelapor_role: currentUser.role,
      created_at: now,
    };

    const existing = await loadCloudDoc<PersiapanKeberangkatan[]>(
      'persiapan_keberangkatan',
      () => []
    );
    existing.unshift(entry);
    await saveCloudDoc('persiapan_keberangkatan', existing.slice(0, 150));

    // 1. Simpan langsung ke public.operasional_lapangan (best-effort kolom adaptif)
    try {
      await safeInsertRow(['operasional_lapangan'], {
        id: toDeterministicUuid(entry.id),
        tanggal: entry.tanggal,
        waktu: entry.waktu,
        jenis_laporan: 'PERSIAPAN_KEBERANGKATAN',
        proyek_id: entry.proyek_id,
        nama_proyek: entry.nama_proyek,
        pemberi_kerja: entry.pemberi_kerja || null,
        mandor_nama: entry.mandor_nama,
        driver_nama: entry.driver_nama,
        laden_nama: entry.laden_nama || null,
        armada_id: entry.armada_id || null,
        nama_armada: entry.nama_armada,
        karyawan_list: entry.karyawan_list,
        material_list: entry.material_list,
        alat_list: entry.alat_list,
        catatan: entry.catatan,
        pelapor_nama: entry.pelapor_nama,
        pelapor_role: entry.pelapor_role,
        created_at: now,
      });
    } catch {
      // Sudah tersimpan permanen di doc:persiapan_keberangkatan (pengaturan_sistem)
    }

    // 2. Sinkronkan otomatis Rotasi Tim Hari Ini (Mandor, Driver, Laden, Karyawan Lapangan) ke rotasi_mandor untuk Staf & Manager Teknik
    try {
      const rotState = await loadCloudDoc<RotasiMandorState>('rotasi_mandor', createInitialRotasiMandor);
      if (!rotState.penugasan_harian) rotState.penugasan_harian = {};
      const profiles = await fetchOrderedProfiles().catch(() => [] as Record<string, unknown>[]);

      const assignRoleForPerson = async (nama: string, nextRole: DailyFieldRole) => {
        const cleanName = nama.trim();
        if (!cleanName) return;
        const lowerName = cleanName.toLowerCase();
        const matchedAnggota = (rotState.anggota || []).find(
          (a) => a.nama.trim().toLowerCase() === lowerName
        );
        const matchedProfile = profiles.find(
          (p) => String(p.nama_lengkap || '').trim().toLowerCase() === lowerName
        );
        const email =
          matchedAnggota?.email ||
          (matchedProfile?.email ? String(matchedProfile.email) : '') ||
          `${lowerName.replace(/[^a-z0-9]+/g, '.')}@ptsmsi.local`;
        const key = email.trim().toLowerCase();
        const profileId = matchedProfile?.id ? String(matchedProfile.id) : matchedAnggota?.profile_id;

        rotState.penugasan_harian![key] = {
          key,
          email,
          profile_id: profileId,
          anggota_id: matchedAnggota?.id,
          nama: cleanName,
          peran_hari_ini: nextRole,
          tanggal,
          updated_at: now,
          updated_by: `${ladenNama} (Persiapan Keberangkatan)`,
          source: 'staf_teknik',
        };

        if (matchedAnggota) {
          matchedAnggota.peran_hari_ini = nextRole;
          matchedAnggota.is_mandor_aktif = nextRole === 'mandor';
          if (nextRole === 'mandor') matchedAnggota.tanggal_ditunjuk = tanggal;
        }
        if (profileId) {
          await safeUpdateRow(['profiles'], 'id', profileId, {
            peran_hari_ini: nextRole,
          }).catch(() => null);
        }
      };

      const assignedNames = new Set<string>();
      await assignRoleForPerson(mandorNama, 'mandor');
      assignedNames.add(mandorNama.toLowerCase());
      await assignRoleForPerson(driverNama, 'driver');
      assignedNames.add(driverNama.toLowerCase());
      if (ladenNama && !assignedNames.has(ladenNama.toLowerCase())) {
        await assignRoleForPerson(ladenNama, 'laden');
        assignedNames.add(ladenNama.toLowerCase());
      }
      for (const kw of karyawanList) {
        if (!assignedNames.has(kw.toLowerCase())) {
          await assignRoleForPerson(kw, 'karyawan_lapangan');
          assignedNames.add(kw.toLowerCase());
        }
      }

      rotState.riwayat.unshift({
        id: `rot-pkb-${entry.id}`,
        tanggal,
        nama_tim: rotState.nama_tim || entry.nama_proyek,
        mandor_baru_nama: `${mandorNama} · Driver ${driverNama} · Laden ${ladenNama}`,
        mandor_sebelumnya_nama: 'Persiapan Keberangkatan',
        ditunjuk_oleh: `${entry.pelapor_nama} (${ROLE_LABELS[entry.pelapor_role] || 'Laden'})`,
        catatan: `Proyek: ${entry.nama_proyek}${karyawanList.length > 0 ? ` · ${karyawanList.length} karyawan lapangan` : ''}`,
        created_at: now,
      });
      rotState.updated_at = now;
      await saveCloudDoc('rotasi_mandor', rotState);
    } catch {
      // Abaikan jika sinkron rotasi gagal sementara
    }

    // 3. Catat Pengeluaran Material & Alat Kerja ke Gudang + Kurangi Stok Tersedia secara otomatis (Kepala & Staf Gudang)
    const gudangDeductedItems: AlatDibawaItem[] = [];
    const parseItemQty = (rawQty: string): number => {
      const m = String(rawQty || '').match(/[\d.,]+/);
      if (!m) return 1;
      const n = Number(m[0].replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(n) && n > 0 ? Math.max(1, Math.round(n)) : 1;
    };

    try {
      const invList = await loadCloudDoc<InventarisFasilitas[]>(
        'inventaris_fasilitas',
        createInitialInventarisFasilitas
      );
      let invChanged = false;
      const gudangRows = await safeSelectOptionalTable('gudang_alat');

      for (const [idx, alat] of alatList.entries()) {
        const qtyNum = parseItemQty(alat.qty);
        const invDoc = invList.find(
          (f) =>
            (alat.source_id && f.id === alat.source_id) ||
            f.nama_item.trim().toLowerCase() === alat.nama.trim().toLowerCase()
        );
        const gudangRow = gudangRows.find(
          (g) =>
            (alat.source_id && String(g.id || '') === alat.source_id) ||
            String(g.nama_item || g.nama_alat || g.nama || '')
              .trim()
              .toLowerCase() === alat.nama.trim().toLowerCase()
        );
        if (invDoc) {
          invDoc.jumlah = Math.max(0, Number(invDoc.jumlah || 0) - qtyNum);
          invDoc.updated_at = now;
          invChanged = true;
        }
        if (gudangRow?.id) {
          const curQty = Number(gudangRow.jumlah ?? gudangRow.qty ?? 0);
          await safeUpdateRow(['gudang_alat'], 'id', String(gudangRow.id), {
            jumlah: Math.max(0, curQty - qtyNum),
            updated_at: now,
          }).catch(() => null);
        }
        gudangDeductedItems.push({
          id: `pkb-alat-${entry.id}-${idx}`,
          source_type: 'inventaris',
          source_id: invDoc?.id || (gudangRow?.id ? String(gudangRow.id) : alat.source_id),
          nama_alat: alat.nama,
          qty: qtyNum,
          satuan: alat.satuan || 'Unit',
          kondisi_awal: 'Baik',
        });
      }
      if (invChanged) {
        await saveCloudDoc('inventaris_fasilitas', invList);
      }

      const warehouseMaterials = materialList.filter((m) => m.tipe === 'material_gudang');
      if (warehouseMaterials.length > 0) {
        const matTables = ['material', 'material_stok', 'material_jaringan'];
        let foundMatTable = 'material';
        let matRows: Array<Record<string, unknown>> = [];
        for (const candidate of matTables) {
          const rows = await safeSelectOptionalTable(candidate);
          if (rows.length > 0) {
            matRows = rows;
            foundMatTable = candidate;
            break;
          }
        }
        for (const [idx, mat] of warehouseMaterials.entries()) {
          const qtyNum = parseItemQty(mat.qty);
          const matRow = matRows.find(
            (m) =>
              (mat.source_id && String(m.id || '') === mat.source_id) ||
              String(m.nama_material || '')
                .trim()
                .toLowerCase() === mat.nama.trim().toLowerCase()
          );
          if (matRow?.id) {
            const curStock = Number(matRow.stok_saat_ini ?? matRow.stok_tersedia ?? 0);
            const nextStock = Math.max(0, curStock - qtyNum);
            await safeUpdateRow(
              [foundMatTable, 'material', 'material_stok', 'material_jaringan'],
              'id',
              String(matRow.id),
              {
                stok_saat_ini: nextStock,
                stok_tersedia: nextStock,
                updated_at: now,
              }
            ).catch(() => null);

            const hargaSatuan = Number(matRow.harga_satuan_terakhir || 0);
            await safeInsertRow(['material_transaksi'], {
              id: newUuid(),
              tanggal,
              material_id: String(matRow.id),
              nama_material: String(matRow.nama_material || mat.nama),
              satuan: String(matRow.satuan || mat.satuan || 'Unit'),
              tipe: 'PEMAKAIAN',
              qty: qtyNum,
              harga_satuan: hargaSatuan,
              total_nilai: qtyNum * hargaSatuan,
              proyek_jaringan: namaProyek,
              pembeli_supplier: `Tim ${mandorNama} / Laden ${ladenNama}`,
              keterangan: `Pengambilan material keberangkatan (${entry.id})`,
              created_by: toNullableUuid(currentUser.id),
              created_by_name: ladenNama,
              created_at: now,
            }).catch(() => null);
          }
          gudangDeductedItems.push({
            id: `pkb-mat-${entry.id}-${idx}`,
            source_type: 'material',
            source_id: matRow?.id ? String(matRow.id) : mat.source_id,
            nama_alat: mat.nama,
            qty: qtyNum,
            satuan: mat.satuan || 'Unit',
            kondisi_awal: 'Baik',
          });
        }
      }

      if (gudangDeductedItems.length > 0) {
        const alatLogs = await loadCloudDoc<AlatDibawaLog[]>('alat_dibawa', createInitialAlatDibawa);
        alatLogs.unshift({
          id: `alt-pkb-${entry.id}`,
          tanggal: entry.tanggal,
          waktu: entry.waktu,
          proyek_id: entry.proyek_id,
          nama_proyek: entry.nama_proyek,
          armada_nama: entry.nama_armada,
          mandor_nama: entry.mandor_nama,
          pelapor_nama: ladenNama,
          pelapor_role: entry.pelapor_role,
          items: gudangDeductedItems,
          status: 'Keluar di Lapangan',
          catatan: entry.catatan || `Otomatis dari Persiapan Keberangkatan (Driver: ${driverNama}, Laden: ${ladenNama})`,
          stock_deducted: true,
          stock_restored: false,
          dikonfirmasi_oleh: `${ladenNama} (Persiapan Keberangkatan)`,
          dikonfirmasi_at: now,
          created_at: now,
          updated_at: now,
        });
        await saveCloudDoc('alat_dibawa', alatLogs.slice(0, 120));
      }
    } catch {
      // Tetap lanjutkan notifikasi dan response utama
    }

    // 4. Kirim Notifikasi Real-Time ke Teknik/Admin & Gudang
    try {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-pkb-${entry.id}`,
        tipe: 'PERSIAPAN_KEBERANGKATAN',
        judul: `Keberangkatan & Rotasi Tim · ${entry.nama_proyek}`,
        pesan: `${ladenNama} mengirim keberangkatan: Mandor ${entry.mandor_nama}, Driver ${entry.driver_nama}, Laden ${ladenNama}${entry.nama_armada && entry.nama_armada !== '-' ? ` (${entry.nama_armada})` : ''}, ${entry.karyawan_list.length} karyawan, ${entry.material_list.length} material, ${entry.alat_list.length} alat. Rotasi harian & rekap Admin Kantor diperbarui otomatis.`,
        severity: 'info',
        target_roles: [
          'staf_teknik',
          'manager_teknik',
          'admin_kantor',
          'admin_aplikasi',
          'direktur_utama',
        ],
        referensi_id: entry.id,
        is_read: false,
        created_at: now,
      });

      if (gudangDeductedItems.length > 0) {
        notifs.unshift({
          id: `notif-pkb-gdg-${entry.id}`,
          tipe: 'ALAT_DIBAWA',
          judul: `Barang Keluar Gudang (${gudangDeductedItems.length} item) · ${entry.nama_proyek}`,
          pesan: `${ladenNama} & Mandor ${entry.mandor_nama} membawa: ${gudangDeductedItems.map((i) => `${i.nama_alat} (${i.qty} ${i.satuan})`).join(', ')}. Stok gudang otomatis berkurang.`,
          severity: 'warning',
          target_roles: [
            'kepala_gudang',
            'staf_gudang',
            'admin_kantor',
            'admin_aplikasi',
          ],
          referensi_id: entry.id,
          is_read: false,
          created_at: now,
        });
      }
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    } catch {
      // Abaikan jika notifikasi gagal
    }

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Persiapan Keberangkatan',
      entry.id,
      `Keberangkatan ${entry.nama_proyek} (Mandor: ${entry.mandor_nama}, Driver: ${entry.driver_nama}, Laden: ${ladenNama}, ${gudangDeductedItems.length} item gudang berkurang otomatis)`
    );

    return entry as T;
  }

  // MANIFEST KEBERANGKATAN TIM LAPANGAN (DRIVER <-> MANDOR <-> DIRUT/ADMIN/MANAGER TEKNIK)
  if (url === '/api/manifest-keberangkatan' && method === 'POST') {
    const namaArmada = String(body.nama_armada || '').trim();
    const driverNama = String(body.driver_nama || currentUser.nama_lengkap).trim();
    const mandorNama = String(body.mandor_nama || '').trim();
    const tujuanProyek = String(body.tujuan_proyek || '').trim();
    if (!namaArmada || !mandorNama || !tujuanProyek) {
      throw new Error('Armada, Mandor, dan tujuan proyek wajib diisi.');
    }
    const now = new Date().toISOString();
    const { tanggal, jam } = getWibNow();
    const rawLaden = Array.isArray(body.laden_list) ? body.laden_list : [];
    const rawKaryawan = Array.isArray(body.karyawan_list) ? body.karyawan_list : [];

    const entry: ManifestKeberangkatan = {
      id: `mnf-${newUuid().slice(0, 8)}`,
      tanggal: String(body.tanggal || tanggal),
      waktu_berangkat: String(body.waktu_berangkat || `${jam.slice(0, 5)} WIB`),
      armada_id: String(body.armada_id || ''),
      nama_armada: namaArmada,
      plat_nomor: String(body.plat_nomor || '').trim(),
      driver_nama: driverNama,
      mandor_nama: mandorNama,
      laden_list: rawLaden.map((v) => String(v).trim()).filter(Boolean),
      karyawan_list: rawKaryawan.map((v) => String(v).trim()).filter(Boolean),
      proyek_id: body.proyek_id ? String(body.proyek_id) : undefined,
      tujuan_proyek: tujuanProyek,
      status: (['Siap Berangkat', 'Di Lapangan', 'Kembali'].includes(String(body.status))
        ? body.status
        : 'Siap Berangkat') as ManifestStatus,
      catatan: String(body.catatan || '').trim(),
      created_by: currentUser.nama_lengkap,
      created_by_role: currentUser.role,
      created_at: now,
      updated_at: now,
    };

    const list = await loadCloudDoc<ManifestKeberangkatan[]>(
      'manifest_keberangkatan',
      createInitialManifestKeberangkatan
    );
    list.unshift(entry);
    await saveCloudDoc('manifest_keberangkatan', list.slice(0, 120));

    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift({
      id: `notif-mnf-${entry.id}`,
      tipe: 'MANIFEST_LAPANGAN',
      judul: `Manifest Keberangkatan · ${entry.nama_armada}`,
      pesan: `Driver ${entry.driver_nama} · Mandor ${entry.mandor_nama} · Tujuan: ${entry.tujuan_proyek} (${entry.status}).`,
      severity: 'info',
      target_roles: ['admin_aplikasi', 'admin_kantor', 'direktur_utama', 'manager_teknik', 'staf_teknik', 'mandor'],
      referensi_id: entry.id,
      is_read: false,
      created_at: now,
    });
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));

    return entry as T;
  }

  if (url.startsWith('/api/manifest-keberangkatan/') && method === 'PATCH') {
    const id = url.replace('/api/manifest-keberangkatan/', '');
    const list = await loadCloudDoc<ManifestKeberangkatan[]>(
      'manifest_keberangkatan',
      createInitialManifestKeberangkatan
    );
    const target = list.find((m) => m.id === id);
    if (!target) throw new Error('Data manifest keberangkatan tidak ditemukan.');
    if (['Siap Berangkat', 'Di Lapangan', 'Kembali'].includes(String(body.status))) {
      target.status = body.status as ManifestStatus;
    }
    if (body.catatan !== undefined) target.catatan = String(body.catatan).trim();
    if (body.mandor_nama !== undefined && String(body.mandor_nama).trim()) {
      target.mandor_nama = String(body.mandor_nama).trim();
    }
    if (Array.isArray(body.laden_list)) {
      target.laden_list = body.laden_list.map((v) => String(v).trim()).filter(Boolean);
    }
    if (Array.isArray(body.karyawan_list)) {
      target.karyawan_list = body.karyawan_list.map((v) => String(v).trim()).filter(Boolean);
    }
    target.updated_at = new Date().toISOString();
    await saveCloudDoc('manifest_keberangkatan', list);
    return target as T;
  }

  // LOG ALAT YANG DIBAWA KE LAPANGAN (LADEN -> KEPALA GUDANG, STAF GUDANG & MANDOR)
  if (url === '/api/alat-dibawa' && method === 'POST') {
    const namaProyek = String(body.nama_proyek || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items: AlatDibawaItem[] = rawItems
      .map((raw, idx) => {
        const obj = (raw || {}) as Record<string, unknown>;
        const namaAlat = String(obj.nama_alat || '').trim();
        const qty = Math.max(1, Number(obj.qty || 1));
        const satuan = String(obj.satuan || 'Unit').trim() || 'Unit';
        const sourceType = (
          obj.source_type === 'inventaris' || obj.source_type === 'material'
            ? obj.source_type
            : undefined
        ) as 'inventaris' | 'material' | undefined;
        const kondisiAwal = (['Baik', 'Perlu Dicek', 'Rusak', 'Hilang'].includes(String(obj.kondisi_awal))
          ? obj.kondisi_awal
          : 'Baik') as AlatDibawaKondisi;
        return {
          id: `alt-item-${Date.now().toString(36)}-${idx}`,
          source_type: sourceType,
          source_id: obj.source_id ? String(obj.source_id) : undefined,
          nama_alat: namaAlat,
          qty,
          satuan,
          kondisi_awal: kondisiAwal,
        };
      })
      .filter((it) => Boolean(it.nama_alat));

    if (!namaProyek || items.length === 0) {
      throw new Error('Pilih proyek tujuan dan tambahkan minimal 1 alat yang dibawa.');
    }

    const now = new Date().toISOString();
    const { tanggal, jam } = getWibNow();

    // Sinkronisasi pengurangan stok real-time dari inventaris/gudang_alat & material
    const invList = await loadCloudDoc<InventarisFasilitas[]>(
      'inventaris_fasilitas',
      createInitialInventarisFasilitas
    );
    let invChanged = false;
    const gudangRows = await safeSelectOptionalTable('gudang_alat');
    const matTables = ['material', 'material_stok', 'material_jaringan'];
    let foundMatTable = 'material';
    let matRows: Array<Record<string, unknown>> = [];
    for (const candidate of matTables) {
      const rows = await safeSelectOptionalTable(candidate);
      if (rows.length > 0) {
        matRows = rows;
        foundMatTable = candidate;
        break;
      }
    }

    for (const item of items) {
      const invDoc =
        item.source_type !== 'material'
          ? invList.find(
              (f) =>
                (item.source_id && f.id === item.source_id) ||
                f.nama_item.trim().toLowerCase() === item.nama_alat.trim().toLowerCase()
            )
          : undefined;
      const gudangRow =
        item.source_type !== 'material'
          ? gudangRows.find(
              (g) =>
                (item.source_id && String(g.id || '') === item.source_id) ||
                String(g.nama_item || g.nama_alat || g.nama || '')
                  .trim()
                  .toLowerCase() === item.nama_alat.trim().toLowerCase()
            )
          : undefined;

      if (invDoc || gudangRow) {
        const currentQty = Number(invDoc?.jumlah ?? gudangRow?.jumlah ?? gudangRow?.qty ?? 0);
        if (item.source_id && currentQty < item.qty) {
          throw new Error(
            `Stok "${item.nama_alat}" tersisa ${currentQty} unit, tidak mencukupi untuk ${item.qty} unit.`
          );
        }
        const nextQty = Math.max(0, currentQty - item.qty);
        item.source_type = 'inventaris';
        item.source_id = invDoc?.id || String(gudangRow?.id || item.source_id || '');
        if (invDoc) {
          invDoc.jumlah = nextQty;
          invDoc.updated_at = now;
          invChanged = true;
        }
        if (gudangRow?.id) {
          try {
            await safeUpdateRow(['gudang_alat'], 'id', String(gudangRow.id), {
              jumlah: nextQty,
              updated_at: now,
            });
          } catch {
            // Abaikan jika tabel gudang_alat hanya read-only atau kolom berbeda
          }
        }
        continue;
      }

      const matRow = matRows.find(
        (m) =>
          (item.source_id && String(m.id || '') === item.source_id) ||
          String(m.nama_material || '')
            .trim()
            .toLowerCase() === item.nama_alat.trim().toLowerCase()
      );
      if (matRow?.id) {
        const currentStock = Number(matRow.stok_saat_ini ?? matRow.stok_tersedia ?? 0);
        if (item.source_id && currentStock < item.qty) {
          throw new Error(
            `Stok "${String(matRow.nama_material || item.nama_alat)}" tersisa ${currentStock} ${String(matRow.satuan || item.satuan)}.`
          );
        }
        const nextStock = Math.max(0, currentStock - item.qty);
        item.source_type = 'material';
        item.source_id = String(matRow.id);
        await safeUpdateRow(
          [foundMatTable, 'material', 'material_stok', 'material_jaringan'],
          'id',
          String(matRow.id),
          {
            stok_saat_ini: nextStock,
            stok_tersedia: nextStock,
            updated_at: now,
          }
        );
      }
    }

    if (invChanged) {
      await saveCloudDoc('inventaris_fasilitas', invList);
    }

    const entry: AlatDibawaLog = {
      id: `alt-${newUuid().slice(0, 8)}`,
      tanggal: String(body.tanggal || tanggal),
      waktu: `${jam.slice(0, 5)} WIB`,
      proyek_id: body.proyek_id ? String(body.proyek_id) : undefined,
      nama_proyek: namaProyek,
      armada_nama: String(body.armada_nama || '-').trim(),
      mandor_nama: String(body.mandor_nama || '-').trim(),
      pelapor_nama: currentUser.nama_lengkap,
      pelapor_role: currentUser.role,
      items,
      status: 'Menunggu Konfirmasi',
      catatan: String(body.catatan || '').trim(),
      stock_deducted: true,
      stock_restored: false,
      created_at: now,
      updated_at: now,
    };

    const list = await loadCloudDoc<AlatDibawaLog[]>('alat_dibawa', createInitialAlatDibawa);
    list.unshift(entry);
    await saveCloudDoc('alat_dibawa', list.slice(0, 120));

    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift({
      id: `notif-alt-${entry.id}`,
      tipe: 'ALAT_DIBAWA',
      judul: `Alat Dibawa (${items.length} jenis) · ${entry.nama_proyek}`,
      pesan: `${entry.pelapor_nama} mencatat ${items.map((i) => `${i.nama_alat} (${i.qty} ${i.satuan})`).join(', ')}.`,
      severity: 'warning',
      target_roles: ['admin_aplikasi', 'admin_kantor', 'direktur_utama', 'kepala_gudang', 'staf_gudang', 'staf_teknik', 'mandor'],
      referensi_id: entry.id,
      is_read: false,
      created_at: now,
    });
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));

    return entry as T;
  }

  if (url.startsWith('/api/alat-dibawa/') && method === 'PATCH') {
    const id = url.replace('/api/alat-dibawa/', '');
    const list = await loadCloudDoc<AlatDibawaLog[]>('alat_dibawa', createInitialAlatDibawa);
    const target = list.find((a) => a.id === id);
    if (!target) throw new Error('Catatan alat dibawa tidak ditemukan.');
    const now = new Date().toISOString();

    if (Array.isArray(body.items)) {
      const incoming = body.items as Array<Record<string, unknown>>;
      target.items = target.items.map((item) => {
        const found = incoming.find((i) => String(i.id || '') === item.id);
        if (!found) return item;
        return {
          ...item,
          kondisi_akhir: (['Baik', 'Perlu Dicek', 'Rusak', 'Hilang'].includes(String(found.kondisi_akhir))
            ? found.kondisi_akhir
            : item.kondisi_akhir) as AlatDibawaKondisi | undefined,
          catatan_kondisi: found.catatan_kondisi !== undefined ? String(found.catatan_kondisi).trim() : item.catatan_kondisi,
        };
      });
    }

    if (['Menunggu Konfirmasi', 'Keluar di Lapangan', 'Dikembalikan'].includes(String(body.status))) {
      const nextStatus = body.status as AlatDibawaStatus;
      const prevStatus = target.status;
      target.status = nextStatus;
      if (nextStatus === 'Keluar di Lapangan') {
        target.dikonfirmasi_oleh = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;
        target.dikonfirmasi_at = now;
      } else if (nextStatus === 'Dikembalikan') {
        target.dikembalikan_oleh = `${currentUser.nama_lengkap} (${ROLE_LABELS[currentUser.role]})`;
        target.dikembalikan_at = now;
        if (prevStatus !== 'Dikembalikan' && target.stock_deducted && !target.stock_restored) {
          const invList = await loadCloudDoc<InventarisFasilitas[]>(
            'inventaris_fasilitas',
            createInitialInventarisFasilitas
          );
          let invChanged = false;
          const gudangRows = await safeSelectOptionalTable('gudang_alat');
          const matTables = ['material', 'material_stok', 'material_jaringan'];
          let foundMatTable = 'material';
          let matRows: Array<Record<string, unknown>> = [];
          for (const candidate of matTables) {
            const rows = await safeSelectOptionalTable(candidate);
            if (rows.length > 0) {
              matRows = rows;
              foundMatTable = candidate;
              break;
            }
          }

          for (const item of target.items) {
            if (item.kondisi_akhir === 'Hilang') continue;
            const invDoc =
              item.source_type !== 'material'
                ? invList.find(
                    (f) =>
                      (item.source_id && f.id === item.source_id) ||
                      f.nama_item.trim().toLowerCase() === item.nama_alat.trim().toLowerCase()
                  )
                : undefined;
            const gudangRow =
              item.source_type !== 'material'
                ? gudangRows.find(
                    (g) =>
                      (item.source_id && String(g.id || '') === item.source_id) ||
                      String(g.nama_item || g.nama_alat || g.nama || '')
                        .trim()
                        .toLowerCase() === item.nama_alat.trim().toLowerCase()
                  )
                : undefined;

            if (invDoc || gudangRow) {
              const currentQty = Number(invDoc?.jumlah ?? gudangRow?.jumlah ?? gudangRow?.qty ?? 0);
              const nextQty = Math.max(0, currentQty + item.qty);
              if (invDoc) {
                invDoc.jumlah = nextQty;
                invDoc.updated_at = now;
                invChanged = true;
              }
              if (gudangRow?.id) {
                try {
                  await safeUpdateRow(['gudang_alat'], 'id', String(gudangRow.id), {
                    jumlah: nextQty,
                    updated_at: now,
                  });
                } catch {
                  // Abaikan jika tabel gudang_alat tidak mendukung update
                }
              }
              continue;
            }

            const matRow = matRows.find(
              (m) =>
                (item.source_id && String(m.id || '') === item.source_id) ||
                String(m.nama_material || '')
                  .trim()
                  .toLowerCase() === item.nama_alat.trim().toLowerCase()
            );
            if (matRow?.id) {
              const currentStock = Number(matRow.stok_saat_ini ?? matRow.stok_tersedia ?? 0);
              const nextStock = Math.max(0, currentStock + item.qty);
              await safeUpdateRow(
                [foundMatTable, 'material', 'material_stok', 'material_jaringan'],
                'id',
                String(matRow.id),
                {
                  stok_saat_ini: nextStock,
                  stok_tersedia: nextStock,
                  updated_at: now,
                }
              );
            }
          }
          if (invChanged) {
            await saveCloudDoc('inventaris_fasilitas', invList);
          }
          target.stock_restored = true;
        }
      }
    }

    if (body.catatan !== undefined) target.catatan = String(body.catatan).trim();
    target.updated_at = now;
    await saveCloudDoc('alat_dibawa', list);
    return target as T;
  }

  // UPDATE MONITORING ARMADA OLEH DRIVER (OLI MESIN/GARDAN/BAN & KONDISI CRANE) -> langsung ke public.armada
  if (url.startsWith('/api/driver-armada/') && method === 'PATCH') {
    const unitIdOrCode = decodeURIComponent(url.replace('/api/driver-armada/', ''));
    const { data: allDbArmada, error: armadaErr } = await sb.from('armada').select('*');
    if (armadaErr) {
      throw new Error(`Gagal membaca data armada Supabase: ${armadaErr.message}`);
    }
    const dbUnit = (allDbArmada || []).find(
      (r) =>
        String(r.id || '') === unitIdOrCode ||
        String(r.kode_unit || r.code_unit || '') === unitIdOrCode
    );
    if (!dbUnit?.id) throw new Error('Unit armada tidak ditemukan di Supabase.');

    const dbId = String(dbUnit.id);
    const dbKode = String(dbUnit.kode_unit || dbUnit.code_unit || '');
    const dbNama = String(dbUnit.nama_unit || dbUnit.nama_kendaraan || 'Unit Armada');
    const dbPlat = String(dbUnit.plat_nomor || '-');
    const punyaCrane = Boolean(dbUnit.punya_crane) || /crane/i.test(dbNama);
    const now = new Date().toISOString();

    const dbUpdates: Record<string, unknown> = {
      updated_driver_at: now,
    };
    if (body.tgl_ganti_oli_mesin) dbUpdates.tgl_ganti_oli_mesin = String(body.tgl_ganti_oli_mesin);
    if (body.tgl_ganti_oli_matic) dbUpdates.tgl_ganti_oli_matic = String(body.tgl_ganti_oli_matic);
    if (body.tgl_ganti_oli_gardan) dbUpdates.tgl_ganti_oli_gardan = String(body.tgl_ganti_oli_gardan);
    if (body.tgl_ganti_ban) dbUpdates.tgl_ganti_ban = String(body.tgl_ganti_ban);
    if (body.kondisi_crane) dbUpdates.kondisi_crane = body.kondisi_crane as CraneCondition;
    if (body.catatan_driver !== undefined) dbUpdates.catatan_driver = String(body.catatan_driver).trim();
    if (body.driver_aktif !== undefined) dbUpdates.driver_aktif = String(body.driver_aktif).trim();

    let nextKondisi: Armada['kondisi'] = (dbUnit.kondisi as Armada['kondisi']) || 'Baik';
    if (body.kondisi_crane === 'Kritis') {
      nextKondisi = 'Dalam Perbaikan';
    } else if (body.kondisi_crane === 'Perlu Servis') {
      nextKondisi = 'Perlu Servis';
    } else if (body.kondisi_crane === 'Normal') {
      nextKondisi = 'Baik';
    }
    dbUpdates.kondisi = nextKondisi;

    const updatedDbRow = await safeUpdateRow(['armada'], 'id', dbId, dbUpdates);

    const fleet = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    const metaIdx = fleet.findIndex((u) => u.id === dbId || u.kode_unit === dbKode);
    const syncedUnit: Armada = {
      ...(metaIdx >= 0 ? fleet[metaIdx] : {}),
      id: dbId,
      kode_unit: dbKode,
      nama_unit: dbNama,
      jenis: (updatedDbRow.jenis as Armada['jenis']) || 'Kendaraan Operasional',
      plat_nomor: dbPlat,
      pemegang: String(updatedDbRow.pemegang || '-'),
      kondisi: nextKondisi,
      punya_crane: punyaCrane,
      tgl_ganti_oli_mesin:
        (dbUpdates.tgl_ganti_oli_mesin as string | undefined) ||
        (updatedDbRow.tgl_ganti_oli_mesin ? String(updatedDbRow.tgl_ganti_oli_mesin) : fleet[metaIdx]?.tgl_ganti_oli_mesin),
      tgl_ganti_oli_matic:
        (dbUpdates.tgl_ganti_oli_matic as string | undefined) ||
        (updatedDbRow.tgl_ganti_oli_matic ? String(updatedDbRow.tgl_ganti_oli_matic) : fleet[metaIdx]?.tgl_ganti_oli_matic),
      tgl_ganti_oli_gardan:
        (dbUpdates.tgl_ganti_oli_gardan as string | undefined) ||
        (updatedDbRow.tgl_ganti_oli_gardan ? String(updatedDbRow.tgl_ganti_oli_gardan) : fleet[metaIdx]?.tgl_ganti_oli_gardan),
      tgl_ganti_ban:
        (dbUpdates.tgl_ganti_ban as string | undefined) ||
        (updatedDbRow.tgl_ganti_ban ? String(updatedDbRow.tgl_ganti_ban) : fleet[metaIdx]?.tgl_ganti_ban),
      kondisi_crane:
        (dbUpdates.kondisi_crane as CraneCondition | undefined) ||
        (updatedDbRow.kondisi_crane ? (String(updatedDbRow.kondisi_crane) as CraneCondition) : fleet[metaIdx]?.kondisi_crane),
      catatan_driver:
        (dbUpdates.catatan_driver as string | undefined) ??
        (updatedDbRow.catatan_driver ? String(updatedDbRow.catatan_driver) : fleet[metaIdx]?.catatan_driver),
      driver_aktif:
        (dbUpdates.driver_aktif as string | undefined) ??
        (updatedDbRow.driver_aktif ? String(updatedDbRow.driver_aktif) : fleet[metaIdx]?.driver_aktif),
      updated_driver_at: now,
      created_at: String(updatedDbRow.created_at || fleet[metaIdx]?.created_at || now),
    };
    if (metaIdx >= 0) {
      fleet[metaIdx] = syncedUnit;
    } else {
      fleet.push(syncedUnit);
    }
    await saveCloudDoc('armada_meta', fleet);

    // Jika Driver input Kondisi Crane Perlu Servis/Kritis, langsung buat notifikasi ke 3 Direktur + Super Admin!
    const kondisiCraneVal = syncedUnit.kondisi_crane;
    if (punyaCrane && (kondisiCraneVal === 'Perlu Servis' || kondisiCraneVal === 'Kritis')) {
      const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
      notifs.unshift({
        id: `notif-crane-${dbId}-${Date.now()}`,
        tipe: 'CRANE_ALERT',
        judul: `URGENT Crane ${kondisiCraneVal} · ${dbKode}`,
        pesan: `Driver ${currentUser.nama_lengkap} melaporkan ${dbNama} (${dbPlat}) berstatus Crane "${kondisiCraneVal}". ${syncedUnit.catatan_driver || ''}`,
        severity: kondisiCraneVal === 'Kritis' ? 'critical' : 'warning',
        target_roles: ['admin_aplikasi', 'direktur_utama', 'direktur_keuangan', 'manager_teknik'],
        referensi_id: dbId,
        is_read: false,
        created_at: now,
      });
      await saveCloudDoc('notifikasi', notifs.slice(0, 80));
    }

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Armada & Perawatan',
      dbId,
      `Update armada ${dbKode} (${dbNama}) — Crane: ${kondisiCraneVal || 'Normal'}`
    );

    return syncedUnit as T;
  }

  // DRIVER MEMILIH ARMADA HARI INI -> simpan ke profil, public.log_pemakaian_armada, & notifikasi ke Staf Teknik + Manager Teknik
  if (url === '/api/driver/pilih-armada' && method === 'POST') {
    const armadaId = String(body.armada_id || '').trim();
    const { tanggal: todayWib, jam: jamWib } = getWibNow();
    const cleanDate = String(body.tanggal || todayWib).slice(0, 10);
    if (!armadaId) {
      throw new Error('Silakan pilih unit armada terlebih dahulu.');
    }

    const fleetMeta = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    const { data: allDbArmada, error: armadaLookupErr } = await sb.from('armada').select('*');
    if (armadaLookupErr) {
      throw new Error(`Gagal memuat data armada Supabase: ${armadaLookupErr.message}`);
    }
    const dbRows = (allDbArmada || []) as Record<string, unknown>[];
    const dbUnit = dbRows.find(
      (r) =>
        String(r.id || '') === armadaId ||
        String(r.kode_unit || r.code_unit || '') === armadaId
    );
    if (!dbUnit) {
      throw new Error('Unit armada tidak ditemukan di tabel public.armada Supabase.');
    }
    const dbKodeResolved = String(dbUnit.kode_unit || dbUnit.code_unit || '');
    const metaUnit = fleetMeta.find(
      (u) => u.id === String(dbUnit.id) || (dbKodeResolved !== '' && u.kode_unit === dbKodeResolved)
    );
    const resolvedUnitId = String(dbUnit.id);
    const resolvedKode = String(dbKodeResolved || metaUnit?.kode_unit || '-').trim();
    const resolvedNama = String(
      dbUnit.nama_unit || dbUnit.nama_kendaraan || metaUnit?.nama_unit || 'Unit Armada'
    ).trim();
    const resolvedPlat = String(dbUnit.plat_nomor || metaUnit?.plat_nomor || '-').trim();

    const logs = await loadCloudDoc<LogPemakaianArmada[]>('log_pemakaian_armada', () => []);
    const conflict = logs.find(
      (l) =>
        l.tanggal === cleanDate &&
        l.status === 'Sedang Dipakai' &&
        (l.armada_id === resolvedUnitId ||
          l.armada_id === armadaId ||
          (resolvedKode !== '-' && l.kode_unit === resolvedKode)) &&
        l.driver_id !== currentUser.id
    );
    if (conflict) {
      throw new Error(
        `Armada ${resolvedNama} (${resolvedPlat}) sedang dipakai oleh ${conflict.driver_nama} hari ini.`
      );
    }

    const nowIso = new Date().toISOString();
    // Tutup sesi aktif sebelumnya milik driver ini pada hari yang sama jika berpindah unit
    for (const l of logs) {
      if (l.tanggal === cleanDate && l.status === 'Sedang Dipakai' && l.driver_id === currentUser.id) {
        l.status = 'Selesai';
        l.jam_selesai = `${jamWib} WIB`;
        l.updated_at = nowIso;
        try {
          await safeUpdateRow(['log_pemakaian_armada'], 'id', l.id, {
            status: 'Selesai',
            jam_selesai: `${jamWib} WIB`,
            updated_at: nowIso,
          });
        } catch {
          // Tabel opsional mungkin belum dibuat di Supabase
        }
      }
    }

    const newLog: LogPemakaianArmada = {
      id: newUuid(),
      tanggal: cleanDate,
      jam_mulai: `${jamWib} WIB`,
      driver_id: currentUser.id,
      driver_nama: currentUser.nama_lengkap,
      armada_id: resolvedUnitId,
      kode_unit: resolvedKode,
      nama_armada: resolvedNama,
      plat_nomor: resolvedPlat,
      status: 'Sedang Dipakai',
      created_at: nowIso,
      updated_at: nowIso,
    };

    try {
      await safeInsertRow(['log_pemakaian_armada'], {
        id: newLog.id,
        tanggal: newLog.tanggal,
        jam_mulai: newLog.jam_mulai,
        driver_id: toNullableUuid(currentUser.id) || currentUser.id,
        driver_nama: newLog.driver_nama,
        armada_id: newLog.armada_id,
        kode_unit: newLog.kode_unit,
        nama_armada: newLog.nama_armada,
        plat_nomor: newLog.plat_nomor,
        status: newLog.status,
        created_at: nowIso,
        updated_at: nowIso,
      });
    } catch {
      // Tetap tersimpan real-time di Cloud Doc log_pemakaian_armada
    }

    logs.unshift(newLog);
    await saveCloudDoc('log_pemakaian_armada', logs.slice(0, 200));

    // Update armada_aktif_id & tanggal_armada_aktif pada profil driver (best-effort di Supabase)
    try {
      await safeUpdateRow(['profiles'], 'id', currentUser.id, {
        armada_aktif_id: resolvedUnitId,
        tanggal_armada_aktif: cleanDate,
      });
    } catch {
      // Kolom opsional mungkin belum dimigrasi di tabel profiles
    }

    const nextUser: UserProfile = {
      ...currentUser,
      armada_aktif_id: resolvedUnitId,
      tanggal_armada_aktif: cleanDate,
    };
    rememberActiveUser(nextUser, options?.token);

    if (metaUnit) {
      metaUnit.driver_aktif = currentUser.nama_lengkap;
      metaUnit.updated_driver_at = nowIso;
      await saveCloudDoc('armada_meta', fleetMeta);
    }

    // Kirim notifikasi real-time ke Staf Teknik & Manager Teknik
    const notifMessage = `${currentUser.nama_lengkap} mulai menggunakan armada ${resolvedNama} - ${resolvedPlat} hari ini`;
    const newNotif: NotifikasiSistem = {
      id: `notif-armada-pakai-${newLog.id}`,
      tipe: 'ARMADA_DIPAKAI',
      judul: `Armada Digunakan · ${resolvedKode}`,
      pesan: notifMessage,
      severity: 'info',
      target_roles: ['staf_teknik', 'manager_teknik'],
      referensi_id: newLog.id,
      is_read: false,
      created_at: nowIso,
    };
    const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
    notifs.unshift(newNotif);
    await saveCloudDoc('notifikasi', notifs.slice(0, 80));

    try {
      await safeInsertRow(['notifikasi'], {
        id: newUuid(),
        judul: newNotif.judul,
        pesan: newNotif.pesan,
        tipe: newNotif.tipe,
        severity: newNotif.severity,
        target_roles: newNotif.target_roles,
        referensi_id: newLog.id,
        is_read: false,
        created_at: nowIso,
      });
    } catch {
      // Fallback ke Cloud Doc notifikasi sudah berhasil
    }

    await insertAuditLog(
      currentUser,
      'CREATE',
      'Log Pemakaian Armada',
      newLog.id,
      notifMessage
    );

    return {
      success: true,
      armada_aktif_id: resolvedUnitId,
      tanggal_armada_aktif: cleanDate,
      log: newLog,
      user: toSafeClientUser(nextUser),
    } as T;
  }

  // DRIVER SELESAI / GANTI ARMADA -> tutup sesi pemakaian & kembalikan ke gerbang pilih armada
  if (url === '/api/driver/selesai-armada' && method === 'POST') {
    const { tanggal: todayWib, jam: jamWib } = getWibNow();
    const nowIso = new Date().toISOString();
    const logs = await loadCloudDoc<LogPemakaianArmada[]>('log_pemakaian_armada', () => []);
    let changed = false;

    for (const l of logs) {
      if (
        l.status === 'Sedang Dipakai' &&
        (l.driver_id === currentUser.id ||
          (l.tanggal === todayWib &&
            l.driver_nama.trim().toLowerCase() === currentUser.nama_lengkap.trim().toLowerCase()))
      ) {
        l.status = 'Selesai';
        l.jam_selesai = `${jamWib} WIB`;
        l.updated_at = nowIso;
        changed = true;
        try {
          await safeUpdateRow(['log_pemakaian_armada'], 'id', l.id, {
            status: 'Selesai',
            jam_selesai: `${jamWib} WIB`,
            updated_at: nowIso,
          });
        } catch {
          // Tabel opsional mungkin belum ada
        }
      }
    }
    if (changed) {
      await saveCloudDoc('log_pemakaian_armada', logs);
    }

    try {
      await safeUpdateRow(['profiles'], 'id', currentUser.id, {
        armada_aktif_id: null,
        tanggal_armada_aktif: null,
      });
    } catch {
      // Abaikan jika kolom belum ada
    }

    const nextUser: UserProfile = {
      ...currentUser,
      armada_aktif_id: undefined,
      tanggal_armada_aktif: undefined,
    };
    rememberActiveUser(nextUser, options?.token);

    await insertAuditLog(
      currentUser,
      'UPDATE',
      'Log Pemakaian Armada',
      currentUser.id,
      `Driver ${currentUser.nama_lengkap} menyelesaikan/mengganti pemakaian armada harian`
    );

    return {
      success: true,
      user: toSafeClientUser(nextUser),
    } as T;
  }

  // UPDATE LIVE GPS TRACKING ARMADA OLEH DRIVER -> public.armada (postgres_changes real-time) + backup armada_meta
  if (url === '/api/driver/gps-update' && method === 'POST') {
    const armadaId = String(body.armada_id || currentUser.armada_aktif_id || '').trim();
    const kodeUnitParam = String(body.kode_unit || body.code_unit || '').trim();
    if (!armadaId && !kodeUnitParam) {
      throw new Error('Armada aktif tidak ditemukan untuk update GPS.');
    }

    const latRaw = body.lat !== null && body.lat !== undefined ? Number(body.lat) : null;
    const lngRaw = body.lng !== null && body.lng !== undefined ? Number(body.lng) : null;
    const hasCoords =
      latRaw !== null &&
      lngRaw !== null &&
      Number.isFinite(latRaw) &&
      Number.isFinite(lngRaw) &&
      Math.abs(latRaw) <= 90 &&
      Math.abs(lngRaw) <= 180;
    const speedRaw =
      body.kecepatan_kmh !== null && body.kecepatan_kmh !== undefined
        ? Number(body.kecepatan_kmh)
        : 0;
    const safeSpeed = Number.isFinite(speedRaw) && speedRaw >= 0 ? Math.min(200, Math.round(speedRaw * 10) / 10) : 0;
    const rawStatus = String(body.status_gps || 'Dalam Perjalanan').trim();
    const statusGps: Armada['status_gps'] =
      rawStatus === 'Tiba di Lokasi' || rawStatus === 'Standby' ? rawStatus : 'Dalam Perjalanan';
    const nowIso = String(body.last_gps_update || new Date().toISOString());

    const fleetMeta = await loadCloudDoc<Armada[]>('armada_meta', () => []);
    const { data: allDbArmada, error: gpsLookupErr } = await sb
      .from('armada')
      .select('*');
    if (gpsLookupErr) {
      throw new Error(`Gagal membaca data armada Supabase: ${gpsLookupErr.message}`);
    }
    const dbRows = (allDbArmada || []) as Record<string, unknown>[];
    const dbUnit = dbRows.find(
      (r) =>
        (armadaId && String(r.id || '') === armadaId) ||
        (kodeUnitParam && String(r.kode_unit || r.code_unit || '') === kodeUnitParam)
    );
    if (!dbUnit?.id) {
      throw new Error('Unit armada tidak ditemukan di tabel public.armada Supabase.');
    }

    const dbUnitId = String(dbUnit.id);
    const dbKodeUnit = String(dbUnit.kode_unit || dbUnit.code_unit || '');
    const metaUnit = fleetMeta.find(
      (u) => u.id === dbUnitId || (dbKodeUnit && u.kode_unit === dbKodeUnit)
    );

    if (metaUnit) {
      if (hasCoords) {
        metaUnit.lat = latRaw;
        metaUnit.lng = lngRaw;
      }
      metaUnit.kecepatan_kmh = statusGps === 'Dalam Perjalanan' ? safeSpeed : 0;
      metaUnit.status_gps = statusGps;
      metaUnit.last_gps_update = nowIso;
      metaUnit.driver_aktif = currentUser.nama_lengkap;
      metaUnit.updated_driver_at = nowIso;
      await saveCloudDoc('armada_meta', fleetMeta);
    }

    const updatePayload: Record<string, unknown> = {
      kecepatan_kmh: statusGps === 'Dalam Perjalanan' ? safeSpeed : 0,
      status_gps: statusGps,
      last_gps_update: nowIso,
      driver_aktif: currentUser.nama_lengkap,
    };
    if (hasCoords) {
      updatePayload.lat = latRaw;
      updatePayload.lng = lngRaw;
    }
    await safeUpdateRow(['armada'], 'id', dbUnitId, updatePayload);

    return {
      success: true,
      db_synced: true,
      armada_id: dbUnitId,
      lat: hasCoords ? latRaw : (dbUnit.lat != null ? Number(dbUnit.lat) : metaUnit?.lat ?? null),
      lng: hasCoords ? lngRaw : (dbUnit.lng != null ? Number(dbUnit.lng) : metaUnit?.lng ?? null),
      kecepatan_kmh: statusGps === 'Dalam Perjalanan' ? safeSpeed : 0,
      status_gps: statusGps,
      last_gps_update: nowIso,
    } as T;
  }

  throw new Error(`Endpoint ${method} ${url} tidak didukung pada sinkronisasi Supabase.`);
}
