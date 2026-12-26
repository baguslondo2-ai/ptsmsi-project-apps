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
  | 'notifikasi';

const memoryCache = new Map<CloudDocKey, unknown>();

function getStorageKey(key: CloudDocKey): string {
  return `doc:${key}`;
}

export async function loadCloudDoc<T>(key: CloudDocKey, createDefault: () => T): Promise<T> {
  if (!isSupabaseConfigured || !supabase) {
    if (!memoryCache.has(key)) {
      memoryCache.set(key, createDefault());
    }
    return structuredClone(memoryCache.get(key) as T);
  }

  const rowId = getStorageKey(key);
  try {
    const { data, error } = await supabase
      .from('rbac_settings')
      .select('permissions')
      .eq('id', rowId)
      .maybeSingle();

    if (!error && data && data.permissions !== null && data.permissions !== undefined) {
      const value =
        typeof data.permissions === 'string'
          ? (JSON.parse(data.permissions) as T)
          : (data.permissions as T);
      memoryCache.set(key, value);
      return structuredClone(value);
    }
  } catch {
    // Lanjut ke fallback audit_logs atau seed default
  }

  // Fallback: baca snapshot terbaru dari audit_logs
  try {
    const { data: logs } = await supabase
      .from('audit_logs')
      .select('detail, waktu')
      .eq('entitas_id', rowId)
      .order('waktu', { ascending: false })
      .limit(1);

    if (logs && logs.length > 0 && logs[0]?.detail) {
      const parsed = JSON.parse(String(logs[0].detail)) as T;
      memoryCache.set(key, parsed);
      return structuredClone(parsed);
    }
  } catch {
    // Gunakan default seed
  }

  if (memoryCache.has(key)) {
    return structuredClone(memoryCache.get(key) as T);
  }

  const seeded = createDefault();
  memoryCache.set(key, seeded);
  // Persist seed secara background tanpa memblokir load awal
  void saveCloudDoc(key, seeded);
  return structuredClone(seeded);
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
