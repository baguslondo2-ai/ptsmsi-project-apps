import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

function isValidHttpUrl(value: string | undefined): value is string {
  if (!value) return false;
  if (value.startsWith('MY_') || value.includes('your_')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function createSafeSupabaseClient(): SupabaseClient | null {
  if (!isValidHttpUrl(rawSupabaseUrl) || !rawSupabaseAnonKey) {
    return null;
  }
  try {
    return createClient(rawSupabaseUrl, rawSupabaseAnonKey);
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient | null = createSafeSupabaseClient();
export const isSupabaseConfigured = supabase !== null;

export function createEphemeralSupabaseClient(): SupabaseClient | null {
  if (!isValidHttpUrl(rawSupabaseUrl) || !rawSupabaseAnonKey) {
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
