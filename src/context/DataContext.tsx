import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { SplitTransitionPhase } from '../components/PostLoginTransition';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import { apiFetch } from '../lib/api';
import {
  DEFAULT_ROLE_PERMISSIONS,
  type AppDataset,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from '../types';

export function normalizeRolePermissions(
  raw?: Record<UserRole, ModuleId[]>
): Record<UserRole, ModuleId[]> {
  if (!raw) return DEFAULT_ROLE_PERMISSIONS;
  const result = { ...DEFAULT_ROLE_PERMISSIONS };
  for (const roleKey of Object.keys(raw) as UserRole[]) {
    const list = Array.isArray(raw[roleKey]) ? raw[roleKey] : [];
    const normalized = Array.from(
      new Set(
        list.map((mod) => {
          const s = mod as string;
          if (s === 'inventaris_fasilitas') return 'material' as ModuleId;
          if (s === 'absensi_karyawan') return 'rotasi_mandor' as ModuleId;
          if (s === 'armada') return 'driver_armada' as ModuleId;
          if (s === 'makan_bbm') return 'payroll' as ModuleId;
          if (s === 'laporan_laden') return 'proyek' as ModuleId;
          return mod;
        })
      )
    );
    result[roleKey] = normalized;
  }
  return result;
}

interface DataContextValue {
  token: string | null;
  user: UserProfile | null;
  rolePermissions: Record<UserRole, ModuleId[]>;
  data: AppDataset | null;
  loadingData: boolean;
  dataError: string | null;
  isDataReady: boolean;
  splitPhase: SplitTransitionPhase;
  setToken: Dispatch<SetStateAction<string | null>>;
  setUser: Dispatch<SetStateAction<UserProfile | null>>;
  setRolePermissions: Dispatch<SetStateAction<Record<UserRole, ModuleId[]>>>;
  setData: Dispatch<SetStateAction<AppDataset | null>>;
  setIsDataReady: Dispatch<SetStateAction<boolean>>;
  setSplitPhase: Dispatch<SetStateAction<SplitTransitionPhase>>;
  syncAllModules: (activeToken?: string) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function GlobalSupabaseSyncProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, ModuleId[]>>(
    DEFAULT_ROLE_PERMISSIONS
  );
  const [data, setData] = useState<AppDataset | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isDataReady, setIsDataReady] = useState(false);
  const [splitPhase, setSplitPhase] = useState<SplitTransitionPhase>('idle');
  const lastSyncAtRef = useRef<number>(0);

  const syncAllModules = useCallback(
    async (explicitToken?: string) => {
      const activeToken = explicitToken ?? token;
      if (!activeToken) return;
      lastSyncAtRef.current = Date.now();
      setLoadingData(true);
      window.dispatchEvent(new CustomEvent('ptsmsi-sync-state', { detail: { loading: true } }));
      setDataError(null);
      try {
        const dataset = await apiFetch<AppDataset>('/api/data', { token: activeToken });
        setData(dataset);
        if (dataset.role_permissions) {
          setRolePermissions(normalizeRolePermissions(dataset.role_permissions));
        }
      } catch (err) {
        setDataError((err as Error).message);
      } finally {
        setLoadingData(false);
        setIsDataReady(true);
        window.dispatchEvent(new CustomEvent('ptsmsi-sync-state', { detail: { loading: false } }));
      }
    },
    [token]
  );

  useEffect(() => {
    if (token && user) {
      void syncAllModules(token);
    }
  }, [token, user, syncAllModules]);

  // Global Supabase Realtime Sync Engine across 12 modules ('global-smsi-sync')
  useSupabaseRealtimeSync({
    token,
    user,
    syncAllModules,
    lastSyncAtRef,
    setUser,
    setToken,
    setData,
    setIsDataReady,
    setSplitPhase,
  });

  return (
    <DataContext.Provider
      value={{
        token,
        user,
        rolePermissions,
        data,
        loadingData,
        dataError,
        isDataReady,
        splitPhase,
        setToken,
        setUser,
        setRolePermissions,
        setData,
        setIsDataReady,
        setSplitPhase,
        syncAllModules,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useDataContext(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useDataContext must be used inside GlobalSupabaseSyncProvider');
  }
  return ctx;
}
