import React, { createContext, useCallback, useContext, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SplitTransitionPhase } from '../components/PostLoginTransition';
import { useSupabaseRealtimeSync, type RealtimeSyncStatus } from '../hooks/useSupabaseRealtimeSync';
import type { AppDataset, UserProfile } from '../types';

interface DataContextValue {
  data: AppDataset | null;
  loadingData: boolean;
  dataError: string | null;
  realtimeStatus: RealtimeSyncStatus;
  syncAllModules: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

interface GlobalSupabaseSyncProviderProps {
  token: string | null;
  user: UserProfile | null;
  data: AppDataset | null;
  loadingData: boolean;
  dataError: string | null;
  fetchData: (activeToken: string) => Promise<void>;
  lastSyncAtRef: MutableRefObject<number>;
  setUser: Dispatch<SetStateAction<UserProfile | null>>;
  setToken: Dispatch<SetStateAction<string | null>>;
  setData: Dispatch<SetStateAction<AppDataset | null>>;
  setIsDataReady: Dispatch<SetStateAction<boolean>>;
  setSplitPhase: Dispatch<SetStateAction<SplitTransitionPhase>>;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
  children: React.ReactNode;
}

export const GlobalSupabaseSyncProvider: React.FC<GlobalSupabaseSyncProviderProps> = ({
  token,
  user,
  data,
  loadingData,
  dataError,
  fetchData,
  lastSyncAtRef,
  setUser,
  setToken,
  setData,
  setIsDataReady,
  setSplitPhase,
  onToast,
  children,
}) => {
  const realtimeStatus = useSupabaseRealtimeSync({
    token,
    user,
    data,
    fetchData,
    lastSyncAtRef,
    setUser,
    setToken,
    setData,
    setIsDataReady,
    setSplitPhase,
    onToast,
  });

  const syncAllModules = useCallback(async () => {
    if (!token) return;
    await fetchData(token);
  }, [token, fetchData]);

  return (
    <DataContext.Provider
      value={{ data, loadingData, dataError, realtimeStatus, syncAllModules }}
    >
      {children}
    </DataContext.Provider>
  );
};

export function useDataContext(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useDataContext harus digunakan di dalam GlobalSupabaseSyncProvider.');
  }
  return ctx;
}
