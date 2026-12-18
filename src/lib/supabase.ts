import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Prioritaskan environment variable (Vercel / AI Studio Secrets / .env);
// Fallback opsional hanya digunakan jika diisi URL & Anon Key Supabase valid (bukan placeholder).
const FALLBACK_SUPABASE_URL = '';
const FALLBACK_SUPABASE_ANON_KEY = '';

const rawSupabaseUrl = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || FALLBACK_SUPABASE_URL
)?.trim();
const rawSupabaseAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || FALLBACK_SUPABASE_ANON_KEY
)?.trim();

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
  return Boolean(value && !isPlaceholderValue(value));
}

function createSafeSupabaseClient(): SupabaseClient | null {
  if (!isValidHttpUrl(rawSupabaseUrl) || !isValidAnonKey(rawSupabaseAnonKey)) {
    return null;
  }
  try {
    return createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient | null = createSafeSupabaseClient();
export const isSupabaseConfigured = supabase !== null;

export function createEphemeralSupabaseClient(): SupabaseClient | null {
  if (!isValidHttpUrl(rawSupabaseUrl) || !isValidAnonKey(rawSupabaseAnonKey)) {
    return null;
  }
  try {
    return createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
}

