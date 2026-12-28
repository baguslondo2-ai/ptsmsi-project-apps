import { supabase, isSupabaseConfigured } from './supabase';

export type CloudDocKey =
  | 'proyek'
  | 'pengajuan_alat'
  | 'inventaris_fasilitas'
  | 'rotasi_mandor'
  | 'laporan_laden'
  | 'manifest_keberangkatan'
  | 'alat_dibawa'
  | 'armada_meta'
  | 'armada_deleted_ids'
  | 'log_pemakaian_armada'
  | 'notifikasi';

const memoryCache = new Map<CloudDocKey, unknown>();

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
    if (!memoryCache.has(key)) {
      memoryCache.set(key, createDefault());
    }
    const { cleaned, changed } = sanitizeLegacyDummyDoc(key, memoryCache.get(key) as T);
    if (changed) memoryCache.set(key, cleaned);
    return structuredClone(cleaned);
  }

  const rowId = getStorageKey(key);
  let queryFailed = false;
  try {
    const { data, error } = await supabase
      .from('rbac_settings')
      .select('permissions')
      .eq('id', rowId)
      .maybeSingle();

    if (!error) {
      if (data && data.permissions !== null && data.permissions !== undefined) {
        const value =
          typeof data.permissions === 'string'
            ? (JSON.parse(data.permissions) as T)
            : (data.permissions as T);
        const { cleaned, changed } = sanitizeLegacyDummyDoc(key, value);
        memoryCache.set(key, cleaned);
        if (changed) void saveCloudDoc(key, cleaned);
        return structuredClone(cleaned);
      }
      memoryCache.delete(key);
      return structuredClone(createDefault());
    }
    queryFailed = true;
  } catch {
    queryFailed = true;
  }

  // Fallback: baca snapshot terbaru dari audit_logs
  try {
    const { data: logs, error: logsErr } = await supabase
      .from('audit_logs')
      .select('detail, waktu')
      .eq('entitas_id', rowId)
      .order('waktu', { ascending: false })
      .limit(1);

    if (!logsErr && logs && logs.length > 0 && logs[0]?.detail) {
      const parsed = JSON.parse(String(logs[0].detail)) as T;
      const { cleaned, changed } = sanitizeLegacyDummyDoc(key, parsed);
      memoryCache.set(key, cleaned);
      if (changed) void saveCloudDoc(key, cleaned);
      return structuredClone(cleaned);
    }
  } catch {
    queryFailed = true;
  }

  if (queryFailed && memoryCache.has(key)) {
    const { cleaned, changed } = sanitizeLegacyDummyDoc(key, memoryCache.get(key) as T);
    if (changed) memoryCache.set(key, cleaned);
    return structuredClone(cleaned);
  }

  return structuredClone(createDefault());
}

export async function saveCloudDoc<T>(key: CloudDocKey, value: T): Promise<T> {
  memoryCache.set(key, structuredClone(value));

  if (!isSupabaseConfigured || !supabase) {
    return structuredClone(value);
  }

  const rowId = getStorageKey(key);
  const nowIso = new Date().toISOString();

  try {
    const { error } = await supabase
      .from('rbac_settings')
      .upsert(
        {
          id: rowId,
          permissions: value,
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      );
    if (!error) {
      return structuredClone(value);
    }
  } catch {
    // Lanjut ke fallback
  }

  try {
    await supabase.from('audit_logs').insert({
      waktu: nowIso,
      user_name: 'Sistem PT SMSI',
      user_role: 'admin_kantor',
      aksi: 'UPDATE',
      modul: `CloudSync:${key}`,
      entitas_id: rowId,
      ringkasan: `Sinkronisasi data modul ${key}`,
      detail: JSON.stringify(value),
    });
  } catch {
    // Tetap simpan di memory cache sesi ini
  }

  return structuredClone(value);
}
