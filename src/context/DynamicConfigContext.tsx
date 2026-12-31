import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { loadCloudDoc, saveCloudDoc } from '../lib/cloudModuleStore';
import {
  loadAppDynamicConfig,
  loadDynamicRecords,
  removeDynamicRecord,
  saveAppDynamicConfig,
  upsertDynamicRecord,
  type DynamicConfigStorageSource,
} from '../lib/dynamicConfigStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { apiFetch } from '../lib/api';
import type {
  AppDataset,
  NotifikasiSistem,
  UserProfile,
  UserRole,
} from '../types';
import {
  createEmptyDynamicConfig,
  type AppDynamicConfig,
  type DynamicRecord,
  type DynamicTabConfig,
  type DynamicWidgetConfig,
  type DynamicWorkflowRule,
  type RbacAction,
} from '../types/dynamicConfig';

interface DynamicConfigContextValue {
  config: AppDynamicConfig;
  records: DynamicRecord[];
  loading: boolean;
  saving: boolean;
  storageSource: DynamicConfigStorageSource;
  saveConfig: (next: AppDynamicConfig) => Promise<void>;
  refreshConfig: () => Promise<void>;
  saveRecord: (params: {
    id?: string;
    tableKey: string;
    widgetId: string;
    tabId: string;
    data: Record<string, string | number>;
    fileUrl?: string;
    fileName?: string;
  }) => Promise<DynamicRecord>;
  deleteRecord: (recordId: string) => Promise<void>;
  getRoleMenuOverrides: (role: UserRole) => DynamicTabConfig[];
  getWidgetsForTab: (role: UserRole, tabId: string) => DynamicWidgetConfig[];
  hasActionPermission: (role: UserRole, moduleId: string, action: RbacAction) => boolean;
  triggerWorkflow: (
    rule: DynamicWorkflowRule,
    context?: { summary?: string; nominal?: number }
  ) => Promise<void>;
}

const DynamicConfigContext = createContext<DynamicConfigContextValue | null>(null);

interface DynamicConfigProviderProps {
  token: string | null;
  user: UserProfile | null;
  data: AppDataset | null;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
  children: React.ReactNode;
}

export const DynamicConfigProvider: React.FC<DynamicConfigProviderProps> = ({
  token,
  user,
  data,
  onNotify,
  children,
}) => {
  const [config, setConfig] = useState<AppDynamicConfig>(createEmptyDynamicConfig);
  const [records, setRecords] = useState<DynamicRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageSource, setStorageSource] =
    useState<DynamicConfigStorageSource>('pengaturan_sistem');
  const isMountedRef = useRef(true);
  const lastRemoteConfigVersionRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshConfig = useCallback(async () => {
    if (!token || !user || !isSupabaseConfigured || !supabase) return;
    try {
      const [{ config: loadedCfg, source }, loadedRecs] = await Promise.all([
        loadAppDynamicConfig(),
        loadDynamicRecords(),
      ]);
      if (!isMountedRef.current) return;
      if (
        lastRemoteConfigVersionRef.current !== null &&
        loadedCfg.version !== lastRemoteConfigVersionRef.current &&
        onNotify
      ) {
        onNotify('Struktur UI & konfigurasi sistem diperbarui real-time oleh Admin Aplikasi.');
      }
      lastRemoteConfigVersionRef.current = loadedCfg.version;
      setConfig(loadedCfg);
      setStorageSource(source);
      setRecords(loadedRecs);
    } catch {
      // Jangan ganggu render utama bila fetch config gagal sementara
    }
  }, [token, user, onNotify]);

  // Initial load hanya setelah login (tidak memblokir halaman login)
  useEffect(() => {
    if (!token || !user) {
      lastRemoteConfigVersionRef.current = null;
      setConfig(createEmptyDynamicConfig());
      setRecords([]);
      return;
    }
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const [{ config: loadedCfg, source }, loadedRecs] = await Promise.all([
          loadAppDynamicConfig(),
          loadDynamicRecords(),
        ]);
        if (!active || !isMountedRef.current) return;
        lastRemoteConfigVersionRef.current = loadedCfg.version;
        setConfig(loadedCfg);
        setStorageSource(source);
        setRecords(loadedRecs);
      } finally {
        if (active && isMountedRef.current) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, user]);

  // Realtime subscription khusus app_dynamic_config, app_dynamic_records, & fallback pengaturan_sistem
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !token || !user) return;

    let timer: number | undefined;
    const debouncedRefresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void refreshConfig();
      }, 120);
    };

    const channel = client
      .channel(`smsi-dynamic-builder-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_dynamic_config' },
        debouncedRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_dynamic_records' },
        debouncedRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pengaturan_sistem' },
        (payload) => {
          const rowKey = String(
            (payload.new as { kunci?: string } | null)?.kunci ||
              (payload.old as { kunci?: string } | null)?.kunci ||
              ''
          );
          if (
            !rowKey ||
            rowKey === 'doc:app_dynamic_config' ||
            rowKey === 'doc:app_dynamic_records'
          ) {
            debouncedRefresh();
          }
        }
      )
      .subscribe();

    return () => {
      window.clearTimeout(timer);
      client.removeChannel(channel);
    };
  }, [token, user, refreshConfig]);

  const saveConfig = useCallback(
    async (next: AppDynamicConfig) => {
      if (!user || user.role !== 'admin_aplikasi') {
        throw new Error('Hanya Admin Aplikasi yang dapat mengubah konfigurasi System & UI Builder.');
      }
      setSaving(true);
      try {
        const res = await saveAppDynamicConfig(next, user.nama_lengkap);
        lastRemoteConfigVersionRef.current = res.config.version;
        if (isMountedRef.current) {
          setConfig(res.config);
          setStorageSource(res.source);
        }
      } finally {
        if (isMountedRef.current) setSaving(false);
      }
    },
    [user]
  );

  const saveRecord = useCallback(
    async (params: {
      id?: string;
      tableKey: string;
      widgetId: string;
      tabId: string;
      data: Record<string, string | number>;
      fileUrl?: string;
      fileName?: string;
    }) => {
      if (!user) throw new Error('Sesi pengguna tidak aktif.');
      const nowIso = new Date().toISOString();
      const existing = params.id ? records.find((r) => r.id === params.id) : undefined;
      const record: DynamicRecord = {
        id: params.id || `drec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        tableKey: params.tableKey,
        widgetId: params.widgetId,
        tabId: params.tabId,
        role: user.role,
        data: params.data,
        fileUrl: params.fileUrl !== undefined ? params.fileUrl : existing?.fileUrl,
        fileName: params.fileName !== undefined ? params.fileName : existing?.fileName,
        createdBy: existing?.createdBy || user.nama_lengkap,
        createdByRole: existing?.createdByRole || user.role,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const saved = await upsertDynamicRecord(record);
      if (isMountedRef.current) {
        setRecords((prev) => {
          const idx = prev.findIndex((r) => r.id === saved.id);
          if (idx >= 0) return prev.map((r) => (r.id === saved.id ? saved : r));
          return [saved, ...prev];
        });
      }
      return saved;
    },
    [user, records]
  );

  const deleteRecord = useCallback(async (recordId: string) => {
    await removeDynamicRecord(recordId);
    if (isMountedRef.current) {
      setRecords((prev) => prev.filter((r) => r.id !== recordId));
    }
  }, []);

  const getRoleMenuOverrides = useCallback(
    (role: UserRole): DynamicTabConfig[] => {
      return config.roleMenus[role] || [];
    },
    [config.roleMenus]
  );

  const getWidgetsForTab = useCallback(
    (role: UserRole, tabId: string): DynamicWidgetConfig[] => {
      return (config.widgets || [])
        .filter((w) => w.role === role && w.tabId === tabId)
        .sort((a, b) => a.order - b.order);
    },
    [config.widgets]
  );

  const hasActionPermission = useCallback(
    (role: UserRole, moduleId: string, action: RbacAction): boolean => {
      if (role === 'admin_aplikasi') return true;
      const explicit = config.rbacActions[role]?.[moduleId]?.[action];
      if (typeof explicit === 'boolean') return explicit;
      return true;
    },
    [config.rbacActions]
  );

  const triggerWorkflow = useCallback(
    async (
      rule: DynamicWorkflowRule,
      context?: { summary?: string; nominal?: number }
    ) => {
      if (!user || !token) return;
      const nowIso = new Date().toISOString();
      const summaryText =
        context?.summary ||
        `Alur "${rule.name}" dipicu oleh ${user.nama_lengkap} (${rule.triggerAction}).`;

      if (rule.effects.includes('send_notification') || rule.effects.includes('forward_dashboard')) {
        const notifs = await loadCloudDoc<NotifikasiSistem[]>('notifikasi', () => []);
        notifs.unshift({
          id: `notif-wf-${Date.now().toString(36)}`,
          tipe: 'PROYEK_WORKFLOW',
          judul: rule.name,
          pesan: summaryText,
          severity: 'info',
          target_roles: Array.from(new Set([rule.targetRole, 'admin_aplikasi'])),
          referensi_id: rule.id,
          is_read: false,
          created_at: nowIso,
        });
        await saveCloudDoc('notifikasi', notifs.slice(0, 80));
      }

      if (rule.effects.includes('record_cashflow')) {
        const firstRek = data?.rekening?.[0];
        const nominal = Number(context?.nominal ?? rule.defaultNominal ?? 0);
        if (firstRek && nominal > 0) {
          await apiFetch('/api/arus-kas', {
            method: 'POST',
            token,
            body: {
              tanggal: nowIso.slice(0, 10),
              rekening_id: firstRek.id,
              tipe: rule.cashflowType || 'KELUAR',
              kategori: rule.cashflowCategory || 'Alur Otomatis Builder',
              nominal,
              keterangan: summaryText,
            },
          });
        }
      }

      onNotify?.(`Alur "${rule.name}" berhasil dijalankan ke ${rule.targetRole}.`);
    },
    [user, token, data?.rekening, onNotify]
  );

  return (
    <DynamicConfigContext.Provider
      value={{
        config,
        records,
        loading,
        saving,
        storageSource,
        saveConfig,
        refreshConfig,
        saveRecord,
        deleteRecord,
        getRoleMenuOverrides,
        getWidgetsForTab,
        hasActionPermission,
        triggerWorkflow,
      }}
    >
      {children}
    </DynamicConfigContext.Provider>
  );
};

export function useDynamicConfig(): DynamicConfigContextValue {
  const ctx = useContext(DynamicConfigContext);
  if (!ctx) {
    throw new Error('useDynamicConfig harus digunakan di dalam DynamicConfigProvider.');
  }
  return ctx;
}
