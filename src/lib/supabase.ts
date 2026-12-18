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

const envSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const envSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const rawSupabaseUrl = isValidHttpUrl(envSupabaseUrl) ? envSupabaseUrl : FALLBACK_SUPABASE_URL;
const rawSupabaseAnonKey = isValidAnonKey(envSupabaseAnonKey) ? envSupabaseAnonKey : FALLBACK_SUPABASE_ANON_KEY;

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

