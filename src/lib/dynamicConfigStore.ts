import {
  createEmptyDynamicConfig,
  type AppDynamicConfig,
  type DynamicRecord,
} from '../types/dynamicConfig';
import { isSupabaseConfigured, supabase } from './supabase';

const FALLBACK_CONFIG_KEY = 'doc:app_dynamic_config';
const FALLBACK_RECORDS_KEY = 'doc:app_dynamic_records';

export type DynamicConfigStorageSource = 'app_dynamic_config' | 'pengaturan_sistem';

function parseJsonConfig(raw: unknown): AppDynamicConfig {
  if (!raw) return createEmptyDynamicConfig();
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!obj || typeof obj !== 'object') return createEmptyDynamicConfig();
    const rec = obj as Partial<AppDynamicConfig>;
    return {
      version: typeof rec.version === 'number' ? rec.version : 1,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      updatedBy: typeof rec.updatedBy === 'string' ? rec.updatedBy : undefined,
      roleMenus: rec.roleMenus && typeof rec.roleMenus === 'object' ? rec.roleMenus : {},
      widgets: Array.isArray(rec.widgets) ? rec.widgets : [],
      workflows: Array.isArray(rec.workflows) ? rec.workflows : [],
      rbacActions:
        rec.rbacActions && typeof rec.rbacActions === 'object' ? rec.rbacActions : {},
    };
  } catch {
    return createEmptyDynamicConfig();
  }
}

export async function loadAppDynamicConfig(): Promise<{
  config: AppDynamicConfig;
  source: DynamicConfigStorageSource;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { config: createEmptyDynamicConfig(), source: 'pengaturan_sistem' };
  }

  // 1. Prioritas utama: tabel native public.app_dynamic_config
  try {
    const { data, error } = await supabase
      .from('app_dynamic_config')
      .select('config_json, updated_at, updated_by')
      .eq('id', 'global')
      .maybeSingle();

    if (!error) {
      if (data?.config_json) {
        const parsed = parseJsonConfig(data.config_json);
        if (data.updated_at) parsed.updatedAt = String(data.updated_at);
        if (data.updated_by) parsed.updatedBy = String(data.updated_by);
        return { config: parsed, source: 'app_dynamic_config' };
      }
      // Tabel sudah ada tetapi masih kosong -> cek fallback sekali untuk migrasi awal
      const { data: fb } = await supabase
        .from('pengaturan_sistem')
        .select('nilai')
        .eq('kunci', FALLBACK_CONFIG_KEY)
        .maybeSingle();
      return {
        config: fb?.nilai ? parseJsonConfig(fb.nilai) : createEmptyDynamicConfig(),
        source: 'app_dynamic_config',
      };
    }
  } catch {
    // Lanjut ke fallback pengaturan_sistem
  }

  // 2. Fallback sinkron real-time melalui public.pengaturan_sistem
  try {
    const { data: sysData, error: sysErr } = await supabase
      .from('pengaturan_sistem')
      .select('nilai')
      .eq('kunci', FALLBACK_CONFIG_KEY)
      .maybeSingle();

    if (!sysErr && sysData?.nilai) {
      return {
        config: parseJsonConfig(sysData.nilai),
        source: 'pengaturan_sistem',
      };
    }
  } catch {
    // Abaikan jika belum tersedia
  }

  return { config: createEmptyDynamicConfig(), source: 'pengaturan_sistem' };
}

export async function saveAppDynamicConfig(
  config: AppDynamicConfig,
  updatedBy: string
): Promise<{ config: AppDynamicConfig; source: DynamicConfigStorageSource }> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Koneksi Supabase tidak tersedia untuk menyimpan konfigurasi.');
  }

  const nowIso = new Date().toISOString();
  const nextConfig: AppDynamicConfig = {
    ...config,
    version: (config.version || 0) + 1,
    updatedAt: nowIso,
    updatedBy,
  };

  // 1. Coba simpan langsung ke tabel native public.app_dynamic_config
  try {
    const { error } = await supabase.from('app_dynamic_config').upsert(
      {
        id: 'global',
        config_json: nextConfig,
        updated_by: updatedBy,
        updated_at: nowIso,
      },
      { onConflict: 'id' }
    );
    if (!error) {
      // Cerminkan juga ke pengaturan_sistem agar perangkat dengan fallback tetap tersinkron
      void supabase
        .from('pengaturan_sistem')
        .upsert(
          {
            kunci: FALLBACK_CONFIG_KEY,
            nilai: JSON.stringify(nextConfig),
            keterangan: 'Konfigurasi dinamis System & UI Builder PT SMSI',
            updated_at: nowIso,
          },
          { onConflict: 'kunci' }
        )
        .then(() => undefined, () => undefined);
      return { config: nextConfig, source: 'app_dynamic_config' };
    }
  } catch {
    // Lanjut fallback
  }

  // 2. Fallback permanen real-time ke public.pengaturan_sistem
  const { error: sysErr } = await supabase.from('pengaturan_sistem').upsert(
    {
      kunci: FALLBACK_CONFIG_KEY,
      nilai: JSON.stringify(nextConfig),
      keterangan: 'Konfigurasi dinamis System & UI Builder PT SMSI',
      updated_at: nowIso,
    },
    { onConflict: 'kunci' }
  );

  if (sysErr) {
    throw new Error(`Gagal menyimpan konfigurasi ke Supabase: ${sysErr.message}`);
  }

  return { config: nextConfig, source: 'pengaturan_sistem' };
}

function normalizeRecordRow(row: Record<string, unknown>): DynamicRecord | null {
  const id = String(row.id || '');
  if (!id) return null;
  let parsedData: Record<string, string | number> = {};
  if (row.data && typeof row.data === 'object') {
    parsedData = row.data as Record<string, string | number>;
  } else if (typeof row.data === 'string') {
    try {
      const p = JSON.parse(row.data);
      if (p && typeof p === 'object') parsedData = p;
    } catch {
      parsedData = {};
    }
  }
  const nowIso = new Date().toISOString();
  return {
    id,
    tableKey: String(row.table_key || row.tableKey || 'default'),
    widgetId: String(row.widget_id || row.widgetId || ''),
    tabId: String(row.tab_id || row.tabId || ''),
    role: String(row.role || 'admin_aplikasi') as DynamicRecord['role'],
    data: parsedData,
    fileUrl: row.file_url ? String(row.file_url) : row.fileUrl ? String(row.fileUrl) : undefined,
    fileName: row.file_name ? String(row.file_name) : row.fileName ? String(row.fileName) : undefined,
    createdBy: String(row.created_by || row.createdBy || 'Pengguna'),
    createdByRole: String(
      row.created_by_role || row.createdByRole || 'admin_aplikasi'
    ) as DynamicRecord['createdByRole'],
    createdAt: String(row.created_at || row.createdAt || nowIso),
    updatedAt: String(row.updated_at || row.updatedAt || nowIso),
  };
}

export async function loadDynamicRecords(): Promise<DynamicRecord[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  // 1. Coba public.app_dynamic_records
  try {
    const { data, error } = await supabase
      .from('app_dynamic_records')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (!error && Array.isArray(data)) {
      return data
        .map((r) => normalizeRecordRow(r as Record<string, unknown>))
        .filter((x): x is DynamicRecord => Boolean(x));
    }
  } catch {
    // Lanjut fallback
  }

  // 2. Fallback pengaturan_sistem
  try {
    const { data: sysData, error: sysErr } = await supabase
      .from('pengaturan_sistem')
      .select('nilai')
      .eq('kunci', FALLBACK_RECORDS_KEY)
      .maybeSingle();

    if (!sysErr && sysData?.nilai) {
      const parsed = typeof sysData.nilai === 'string' ? JSON.parse(sysData.nilai) : sysData.nilai;
      if (Array.isArray(parsed)) {
        return parsed
          .map((r) => normalizeRecordRow(r as Record<string, unknown>))
          .filter((x): x is DynamicRecord => Boolean(x));
      }
    }
  } catch {
    // Abaikan
  }

  return [];
}

export async function upsertDynamicRecord(record: DynamicRecord): Promise<DynamicRecord> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Koneksi Supabase tidak tersedia untuk menyimpan data.');
  }

  // 1. Coba native table public.app_dynamic_records
  try {
    const { error } = await supabase.from('app_dynamic_records').upsert(
      {
        id: record.id,
        table_key: record.tableKey,
        widget_id: record.widgetId,
        tab_id: record.tabId,
        role: record.role,
        data: record.data,
        file_url: record.fileUrl || null,
        file_name: record.fileName || null,
        created_by: record.createdBy,
        created_by_role: record.createdByRole,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (!error) return record;
  } catch {
    // Lanjut fallback
  }

  // 2. Fallback pengaturan_sistem (list maksimal 300 record terbaru)
  const existing = await loadDynamicRecords();
  const idx = existing.findIndex((r) => r.id === record.id);
  const nextList =
    idx >= 0
      ? existing.map((r) => (r.id === record.id ? record : r))
      : [record, ...existing];
  const trimmed = nextList.slice(0, 300);

  const { error: sysErr } = await supabase.from('pengaturan_sistem').upsert(
    {
      kunci: FALLBACK_RECORDS_KEY,
      nilai: JSON.stringify(trimmed),
      keterangan: 'Rekaman data dinamis System & UI Builder PT SMSI',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'kunci' }
  );

  if (sysErr) {
    throw new Error(`Gagal menyimpan data dinamis: ${sysErr.message}`);
  }
  return record;
}

export async function removeDynamicRecord(recordId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  try {
    const { error } = await supabase.from('app_dynamic_records').delete().eq('id', recordId);
    if (!error) return;
  } catch {
    // Lanjut fallback
  }

  const existing = await loadDynamicRecords();
  const nextList = existing.filter((r) => r.id !== recordId);
  const { error: sysErr } = await supabase.from('pengaturan_sistem').upsert(
    {
      kunci: FALLBACK_RECORDS_KEY,
      nilai: JSON.stringify(nextList),
      keterangan: 'Rekaman data dinamis System & UI Builder PT SMSI',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'kunci' }
  );
  if (sysErr) {
    throw new Error(`Gagal menghapus data dinamis: ${sysErr.message}`);
  }
}
