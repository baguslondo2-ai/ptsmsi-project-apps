import { supabase, isSupabaseConfigured } from './supabase';

export type CloudDocKey =
  | 'proyek'
  | 'completed_jobs_archive'
  | 'pengajuan_alat'
  | 'inventaris_fasilitas'
  | 'rotasi_mandor'
  | 'laporan_laden'
  | 'manifest_keberangkatan'
  | 'persiapan_keberangkatan'
  | 'alat_dibawa'
  | 'armada_meta'
  | 'armada_deleted_ids'
  | 'log_pemakaian_armada'
  | 'notifikasi'
  | 'pt_smsi_seed_30_staff_v1';

const LEGACY_DUMMY_PROYEK_IDS = new Set(['pry-001', 'pry-002', 'pry-003', 'pry-004']);
const LEGACY_DUMMY_LADEN_IDS = new Set(['lpl-001', 'lpl-002']);
const LEGACY_DUMMY_PENGAJUAN_ALAT_IDS = new Set(['pga-001', 'pga-002']);
const LEGACY_DUMMY_INVENTARIS_IDS = new Set(['inv-001', 'inv-002', 'inv-003', 'inv-004']);
const LEGACY_DUMMY_MANIFEST_IDS = new Set(['mnf-001']);
const LEGACY_DUMMY_ALAT_DIBAWA_IDS = new Set(['alt-001']);
const LEGACY_DUMMY_TIM_IDS = new Set([
  'tm-1',
  'tm-2',
  'tm-3',
  'tm-4',
  'tm-5',
  'tm-6',
  'tm-7',
  'tm-8',
]);
const LEGACY_DUMMY_ROTASI_LOG_IDS = new Set(['rot-init-1']);

function sanitizeLegacyDummyDoc<T>(key: CloudDocKey, raw: T): { cleaned: T; changed: boolean } {
  if (key === 'proyek' && Array.isArray(raw)) {
    const filtered = raw.filter(
      (item) => !LEGACY_DUMMY_PROYEK_IDS.has(String((item as { id?: string })?.id || ''))
    );
    return { cleaned: filtered as T, changed: filtered.length !== raw.length };
  }
  if (key === 'laporan_laden' && Array.isArray(raw)) {
    const filtered = raw.filter(
      (item) => !LEGACY_DUMMY_LADEN_IDS.has(String((item as { id?: string })?.id || ''))
    );
    return { cleaned: filtered as T, changed: filtered.length !== raw.length };
  }
  if (key === 'pengajuan_alat' && Array.isArray(raw)) {
    const filtered = raw.filter(
      (item) => !LEGACY_DUMMY_PENGAJUAN_ALAT_IDS.has(String((item as { id?: string })?.id || ''))
    );
    return { cleaned: filtered as T, changed: filtered.length !== raw.length };
  }
  if (key === 'inventaris_fasilitas' && Array.isArray(raw)) {
    const filtered = raw.filter(
      (item) => !LEGACY_DUMMY_INVENTARIS_IDS.has(String((item as { id?: string })?.id || ''))
    );
    return { cleaned: filtered as T, changed: filtered.length !== raw.length };
  }
  if (key === 'manifest_keberangkatan' && Array.isArray(raw)) {
    const filtered = raw.filter(
      (item) => !LEGACY_DUMMY_MANIFEST_IDS.has(String((item as { id?: string })?.id || ''))
    );
    return { cleaned: filtered as T, changed: filtered.length !== raw.length };
  }
  if (key === 'alat_dibawa' && Array.isArray(raw)) {
    const filtered = raw.filter(
      (item) => !LEGACY_DUMMY_ALAT_DIBAWA_IDS.has(String((item as { id?: string })?.id || ''))
    );
    return { cleaned: filtered as T, changed: filtered.length !== raw.length };
  }
  if (key === 'rotasi_mandor' && raw && typeof raw === 'object') {
    const doc = raw as {
      anggota?: Array<{ id?: string }>;
      riwayat?: Array<{ id?: string }>;
    };
    const origAnggota = Array.isArray(doc.anggota) ? doc.anggota : [];
    const origRiwayat = Array.isArray(doc.riwayat) ? doc.riwayat : [];
    const cleanAnggota = origAnggota.filter(
      (a) => !LEGACY_DUMMY_TIM_IDS.has(String(a?.id || ''))
    );
    const cleanRiwayat = origRiwayat.filter(
      (r) => !LEGACY_DUMMY_ROTASI_LOG_IDS.has(String(r?.id || ''))
    );
    const changed =
      cleanAnggota.length !== origAnggota.length || cleanRiwayat.length !== origRiwayat.length;
    if (changed) {
      return {
        cleaned: {
          ...(raw as Record<string, unknown>),
          anggota: cleanAnggota,
          riwayat: cleanRiwayat,
        } as T,
        changed: true,
      };
    }
  }
  return { cleaned: raw, changed: false };
}

function getStorageKey(key: CloudDocKey): string {
  return `doc:${key}`;
}

export async function loadCloudDoc<T>(key: CloudDocKey, createDefault: () => T): Promise<T> {
  if (!isSupabaseConfigured || !supabase) {
    return structuredClone(createDefault());
  }

  const rowKey = getStorageKey(key);

  // 1. Sumber utama Cloud Doc: public.pengaturan_sistem (kolom kunci, nilai)
  try {
    const { data: sysData, error: sysErr } = await supabase
      .from('pengaturan_sistem')
      .select('nilai')
      .eq('kunci', rowKey)
      .maybeSingle();

    if (!sysErr && sysData && sysData.nilai !== null && sysData.nilai !== undefined) {
      const parsed =
        typeof sysData.nilai === 'string'
          ? (JSON.parse(sysData.nilai) as T)
          : (sysData.nilai as T);
      const { cleaned, changed } = sanitizeLegacyDummyDoc(key, parsed);
      if (changed) void saveCloudDoc(key, cleaned).catch(() => {});
      return structuredClone(cleaned);
    }
  } catch {
    // Lanjut cek legacy fallback bila perlu
  }

  // 2. Fallback read-only skema lama (rbac_settings.id)
  try {
    const { data, error } = await supabase
      .from('rbac_settings')
      .select('permissions')
      .eq('id', rowKey)
      .maybeSingle();

    if (!error && data && data.permissions !== null && data.permissions !== undefined) {
      const value =
        typeof data.permissions === 'string'
          ? (JSON.parse(data.permissions) as T)
          : (data.permissions as T);
      const { cleaned } = sanitizeLegacyDummyDoc(key, value);
      return structuredClone(cleaned);
    }
  } catch {
    // Abaikan jika skema rbac_settings memakai role_name
  }

  return structuredClone(createDefault());
}

export async function saveCloudDoc<T>(key: CloudDocKey, value: T): Promise<T> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Koneksi Supabase tidak tersedia untuk menyimpan data.');
  }

  const rowKey = getStorageKey(key);
  const nowIso = new Date().toISOString();
  const serialized = JSON.stringify(value);

  // 1. Simpan permanen ke public.pengaturan_sistem (kunci, nilai, keterangan, updated_at)
  const { error: sysErr } = await supabase.from('pengaturan_sistem').upsert(
    {
      kunci: rowKey,
      nilai: serialized,
      keterangan: `Dokumen sinkronisasi modul ${key}`,
      updated_at: nowIso,
    },
    { onConflict: 'kunci' }
  );

  if (!sysErr) {
    return structuredClone(value);
  }

  // 2. Fallback skema alternatif rbac_settings (hanya bila skema tersebut tersedia)
  const { error: rbacErr } = await supabase.from('rbac_settings').upsert(
    {
      id: rowKey,
      permissions: value,
      updated_at: nowIso,
    },
    { onConflict: 'id' }
  );

  if (!rbacErr) {
    return structuredClone(value);
  }

  throw new Error(
    `Gagal menyimpan dokumen ${key} ke Supabase: ${sysErr.message || rbacErr.message}`
  );
}
