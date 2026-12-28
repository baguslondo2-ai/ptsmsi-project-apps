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

function isValidHttpUrl(value: string | undefined): value is string {
  if (!value || isPlaceholderValue(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string | undefined): value is string {
  return Boolean(value && !isPlaceholderValue(value) && !value.startsWith('sb_secret_'));
}

function isValidSupabaseUrl(value: string | undefined): value is string {
  if (!isValidHttpUrl(value)) return false;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    return host.endsWith('.supabase.co') || host.endsWith('.supabase.in');
  } catch {
    return false;
  }
}

const envSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const envSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const SUPABASE_URL = isValidSupabaseUrl(envSupabaseUrl) ? envSupabaseUrl : FALLBACK_SUPABASE_URL;
const SUPABASE_ANON_KEY =
  isValidSupabaseUrl(envSupabaseUrl) && isValidAnonKey(envSupabaseAnonKey)
    ? envSupabaseAnonKey
    : FALLBACK_SUPABASE_ANON_KEY;

const globalForSupabase = globalThis as unknown as {
  __ptSmsiSupabaseSingleton?: SupabaseClient;
};

function getOrCreateSupabaseSingleton(): SupabaseClient | null {
  if (globalForSupabase.__ptSmsiSupabaseSingleton) {
    return globalForSupabase.__ptSmsiSupabaseSingleton;
  }
  if (!isValidHttpUrl(SUPABASE_URL) || !isValidAnonKey(SUPABASE_ANON_KEY)) {
    return null;
  }
  try {
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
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
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient | null = getOrCreateSupabaseSingleton();
export const isSupabaseConfigured = supabase !== null;
