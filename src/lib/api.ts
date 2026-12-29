import { handleLocalFallback } from './localUsersDb';
import { isSupabaseConfigured } from './supabase';
import { handleSupabaseRequest } from './supabaseData';

export async function apiFetch<T>(
  url: string,
  options?: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    token?: string;
    body?: unknown;
  }
): Promise<T> {
  // Single Source of Truth: ketika Supabase aktif, seluruh read/write wajib langsung ke Supabase
  if (isSupabaseConfigured) {
    const method = options?.method || 'GET';
    const isMutation = method !== 'GET';
    if (isMutation && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ptsmsi-local-write'));
    }
    try {
      const result = await handleSupabaseRequest<T>(url, options);
      if (isMutation && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ptsmsi-local-write'));
      }
      return result;
    } catch (err) {
      if (isMutation && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ptsmsi-local-write'));
      }
      throw err;
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const isLocalSpaToken = Boolean(options?.token?.startsWith('spa-session:'));
  if (isLocalSpaToken) {
    return handleLocalFallback<T>(url, options);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: options?.method || 'GET',
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    return handleLocalFallback<T>(url, options);
  }

  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 || !contentType.includes('application/json')) {
    return handleLocalFallback<T>(url, options);
  }

  const payload = await res.json().catch(() => null);
  if (!payload || typeof payload !== 'object') {
    return handleLocalFallback<T>(url, options);
  }

  if (!res.ok) {
    throw new Error((payload as { error?: string }).error || `Permintaan gagal (${res.status})`);
  }
  return payload as T;
}
