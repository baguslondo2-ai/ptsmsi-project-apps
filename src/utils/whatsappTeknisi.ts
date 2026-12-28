import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

export const WA_TEKNISI_SETTING_KEY = 'wa_teknisi_armada';

/**
 * Bersihkan karakter non-angka dan pastikan nomor WhatsApp diawali kode negara 62.
 */
export function normalizeWaNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return `62${digits}`;
}

/**
 * Baca nomor WA teknisi secara real-time dari tabel public.pengaturan_sistem.
 */
export async function fetchWaTeknisiNumber(): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Koneksi database Supabase belum aktif.');
  }
  const { data, error } = await supabase
    .from('pengaturan_sistem')
    .select('*')
    .eq('kunci', WA_TEKNISI_SETTING_KEY)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Gagal membaca nomor WhatsApp teknisi dari pengaturan_sistem: ${error.message}`
    );
  }
  const rawVal =
    (data as Record<string, unknown> | null)?.nilai ??
    (data as Record<string, unknown> | null)?.value ??
    '';
  return normalizeWaNumber(String(rawVal || ''));
}

/**
 * Simpan nomor WA teknisi ke public.pengaturan_sistem (khusus admin_aplikasi).
 */
export async function saveWaTeknisiNumber(
  rawNumber: string,
  user: UserProfile
): Promise<string> {
  const roleNorm = String(user?.role || '').trim().toLowerCase();
  if (roleNorm !== 'admin_aplikasi') {
    throw new Error(
      'Akses ditolak. Hanya Admin Aplikasi yang dapat mengubah nomor WhatsApp teknisi.'
    );
  }

  const normalized = normalizeWaNumber(rawNumber);
  if (!normalized || normalized.length < 10) {
    throw new Error(
      'Nomor WhatsApp teknisi tidak valid. Gunakan format Indonesia (contoh: 6281234567890).'
    );
  }

  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Koneksi database Supabase belum aktif.');
  }

  const nowIso = new Date().toISOString();

  // Coba upsert lengkap dengan updated_at terlebih dahulu
  const primary = await supabase
    .from('pengaturan_sistem')
    .upsert(
      {
        kunci: WA_TEKNISI_SETTING_KEY,
        nilai: normalized,
        updated_at: nowIso,
      },
      { onConflict: 'kunci' }
    );

  if (!primary.error) {
    return normalized;
  }

  const msg = primary.error.message.toLowerCase();

  // Fallback jika kolom updated_at tidak ada pada skema tabel
  if (msg.includes('updated_at') || msg.includes('column')) {
    const noTs = await supabase
      .from('pengaturan_sistem')
      .upsert(
        {
          kunci: WA_TEKNISI_SETTING_KEY,
          nilai: normalized,
        },
        { onConflict: 'kunci' }
      );
    if (!noTs.error) {
      return normalized;
    }
  }

  // Fallback jika kunci belum memiliki UNIQUE constraint untuk ON CONFLICT
  const { data: existing, error: existErr } = await supabase
    .from('pengaturan_sistem')
    .select('kunci')
    .eq('kunci', WA_TEKNISI_SETTING_KEY)
    .maybeSingle();

  if (existErr) {
    throw new Error(`Gagal menyimpan nomor WA teknisi: ${primary.error.message}`);
  }

  if (existing) {
    const upd = await supabase
      .from('pengaturan_sistem')
      .update({ nilai: normalized })
      .eq('kunci', WA_TEKNISI_SETTING_KEY);
    if (upd.error) {
      throw new Error(`Gagal memperbarui nomor WA teknisi: ${upd.error.message}`);
    }
    return normalized;
  }

  const ins = await supabase
    .from('pengaturan_sistem')
    .insert({ kunci: WA_TEKNISI_SETTING_KEY, nilai: normalized });
  if (ins.error) {
    throw new Error(`Gagal menambahkan nomor WA teknisi: ${ins.error.message}`);
  }
  return normalized;
}

export interface ServisWaMessageParams {
  nomorWa: string;
  namaUnit: string;
  platNomor: string;
  driverPelapor: string;
  jenisServis: string;
  estimasiBiayaLabel: string;
  keluhanDetail: string;
}

export function buildServisWaUrl(params: ServisWaMessageParams): string {
  const cleanPhone = normalizeWaNumber(params.nomorWa);
  const lines = [
    'LAPORAN SERVIS ARMADA - PT SMSI',
    `Unit & Plat Nomor: ${params.namaUnit} - ${params.platNomor}`,
    `Driver Pelapor: ${params.driverPelapor}`,
    `Jenis Servis / Komponen: ${params.jenisServis}`,
    `Estimasi Biaya & Keluhan: ${params.estimasiBiayaLabel}${params.keluhanDetail ? ` | ${params.keluhanDetail}` : ''}`,
  ];
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function openExternalWaLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
