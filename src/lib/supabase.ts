import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Prioritaskan environment variable yang valid (Vercel / AI Studio Secrets / .env);
// Fallback ke URL & Publishable (public client) key proyek Supabase PT SMSI agar Preview AI Studio,
// GitHub, Vercel, dan PWA selalu terhubung ke database cloud yang sama.
const FALLBACK_SUPABASE_URL = 'https://nssfwnybzfegeleccihu.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable__bGMhBTxma-kKUB-XVzu1w_fe-j0cLf';

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true;
  const upper = value.toUpperCase();
  return (
    value.startsWith('MY_') ||
    value.includes('your_') ||
    upper.includes('TEMPEL_') ||
    upper.includes('[TEMPEL')
  );
}

function isValidSupabaseUrl(value: string | undefined): value is string {
  if (!value || isPlaceholderValue(value)) return false;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      (host.endsWith('.supabase.co') || host.endsWith('.supabase.in'))
    );
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string | undefined): value is string {
  return Boolean(value && !isPlaceholderValue(value) && !value.startsWith('sb_secret_'));
}

const envSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const envSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const SUPABASE_URL = isValidSupabaseUrl(envSupabaseUrl) ? envSupabaseUrl : FALLBACK_SUPABASE_URL;
const SUPABASE_ANON_KEY = isValidAnonKey(envSupabaseAnonKey) ? envSupabaseAnonKey : FALLBACK_SUPABASE_ANON_KEY;

const globalForSupabase = globalThis as unknown as {
  __ptSmsiSupabaseSingleton?: SupabaseClient;
};

function createSafeAuthStorage() {
  const memoryStore = new Map<string, string>();
  const canUseLocalStorage = () => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      const testKey = '__pt_smsi_ls_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  };

  const hasLs = canUseLocalStorage();

  return {
    getItem: (key: string): string | null => {
      if (hasLs) {
        try {
          return window.localStorage.getItem(key);
        } catch {
          // Fallback ke memoryStore jika diblokir iframe sandbox
        }
      }
      return memoryStore.get(key) ?? null;
    },
    setItem: (key: string, value: string): void => {
      memoryStore.set(key, value);
      if (hasLs) {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // Tetap tersimpan di memoryStore
        }
      }
    },
    removeItem: (key: string): void => {
      memoryStore.delete(key);
      if (hasLs) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Abaikan SecurityError
        }
      }
    },
  };
}

function getOrCreateSupabaseSingleton(): SupabaseClient | null {
  if (globalForSupabase.__ptSmsiSupabaseSingleton) {
    return globalForSupabase.__ptSmsiSupabaseSingleton;
  }
  if (!isValidSupabaseUrl(SUPABASE_URL) || !isValidAnonKey(SUPABASE_ANON_KEY)) {
    return null;
  }
  try {
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storage: createSafeAuthStorage(),
        storageKey: 'pt-smsi-auth-singleton',
      },
      global: {
        fetch: (input, init) => {
          const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
          if (method === 'GET' || method === 'HEAD') {
            return fetch(input, { ...init, cache: 'no-store' });
          }
          return fetch(input, init);
        },
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
    globalForSupabase.__ptSmsiSupabaseSingleton = client;
    return client;
  } catch (err) {
    console.warn('[PT SMSI] Gagal menginisialisasi Supabase client:', (err as Error)?.message || err);
    return null;
  }
}

export const supabase: SupabaseClient | null = getOrCreateSupabaseSingleton();
export const isSupabaseConfigured = supabase !== null;
