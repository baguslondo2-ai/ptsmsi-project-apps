import {
  DAILY_FIELD_ROLE_LABELS,
  isFieldWorkerRole,
  normalizeDailyFieldRole,
  type AppDataset,
  type DailyFieldRole,
  type FieldWorkerAssignment,
  type PenugasanHarianEntry,
  type RotasiMandorState,
  type UserProfile,
} from '../types';

export const DAILY_ROLE_DESCRIPTIONS: Record<DailyFieldRole, string> = {
  karyawan_lapangan: 'Dashboard standar: Absensi Harian GPS, Uang Makan & Gaji Bulanan',
  mandor: 'Fitur aktif: Kelola Tim (8 Orang) & Laporan Mandor terhubung ke Kepala Mandor',
  laden: 'Fitur aktif: Laporan Progres Proyek Real-Time ke Kepala Mandor & Direktur Teknik',
  driver: 'Fitur aktif: Pilih Armada & Cek Oli/Ban/Crane (notifikasi H-7 ke 3 Direktur)',
};

export const DAILY_ROLE_BADGE_STYLES: Record<DailyFieldRole, string> = {
  karyawan_lapangan: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
  mandor: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
  laden: 'bg-sky-500/15 text-sky-400 border-sky-500/40',
  driver: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
};

export const DAILY_ROLE_SOURCE_LABELS: Record<PenugasanHarianEntry['source'], string> = {
  admin_aplikasi: 'Admin Aplikasi',
  kepala_mandor: 'Kepala Mandor',
  admin_kantor: 'Admin Kantor',
  direktur_utama: 'Direktur Utama',
  mandor: 'Mandor Aktif',
  self_assign: 'Absen Masuk (Self-Assign)',
};

export function getTodayWibDateStr(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

export function findPenugasanEntry(
  rotasi: RotasiMandorState | undefined,
  user: Pick<UserProfile, 'id' | 'email' | 'nama_lengkap'>
): PenugasanHarianEntry | undefined {
  const map = rotasi?.penugasan_harian;
  if (!map) return undefined;
  const emailKey = (user.email || '').trim().toLowerCase();
  if (emailKey && map[emailKey]) return map[emailKey];
  const entries = Object.values(map);
  return entries.find(
    (e) =>
      (Boolean(e.profile_id) && e.profile_id === user.id) ||
      (Boolean(emailKey) && e.email.trim().toLowerCase() === emailKey) ||
      e.nama.trim().toLowerCase() === (user.nama_lengkap || '').trim().toLowerCase()
  );
}

export function resolveEffectiveDailyRole(
  user: UserProfile,
  rotasi?: RotasiMandorState,
  roster?: FieldWorkerAssignment[]
): { role: DailyFieldRole; entry?: PenugasanHarianEntry } {
  const entry = findPenugasanEntry(rotasi, user);
  const today = getTodayWibDateStr();
  if (entry && entry.tanggal === today) {
    return { role: entry.peran_hari_ini, entry };
  }

  const emailKey = (user.email || '').trim().toLowerCase();
  const matchedMember = (rotasi?.anggota || []).find(
    (a) =>
      (Boolean(a.profile_id) && a.profile_id === user.id) ||
      (Boolean(emailKey) && a.email.trim().toLowerCase() === emailKey) ||
      a.nama.trim().toLowerCase() === (user.nama_lengkap || '').trim().toLowerCase()
  );
  if (matchedMember) {
    if (matchedMember.peran_hari_ini) {
      return { role: matchedMember.peran_hari_ini, entry };
    }
    if (matchedMember.is_mandor_aktif) {
      return { role: 'mandor', entry };
    }
  }

  const rosterMatch = (roster || []).find(
    (w) =>
      (Boolean(w.profile_id) && w.profile_id === user.id) ||
      (Boolean(emailKey) && w.email.trim().toLowerCase() === emailKey)
  );
  if (rosterMatch && (!rosterMatch.tanggal || rosterMatch.tanggal === today)) {
    return { role: rosterMatch.peran_hari_ini, entry };
  }

  const fromProfile = normalizeDailyFieldRole(user.peran_hari_ini);
  if (fromProfile) {
    return { role: fromProfile, entry };
  }

  if (entry) {
    return { role: entry.peran_hari_ini, entry };
  }

  return {
    role: isFieldWorkerRole(user.role) ? user.role : 'karyawan_lapangan',
    entry,
  };
}

export function buildFieldWorkerRoster(data: AppDataset): FieldWorkerAssignment[] {
  const today = getTodayWibDateStr();
  const map = new Map<string, FieldWorkerAssignment>();
  const penugasanMap = data.rotasi_mandor?.penugasan_harian || {};

  // 1. Seed dari pekerja_lapangan yang dikirim server/Supabase (akun profil lapangan aktif)
  for (const worker of data.pekerja_lapangan || []) {
    const key = (worker.email || worker.key || worker.nama).trim().toLowerCase();
    if (!key) continue;
    const assigned = penugasanMap[key];
    const effectiveRole =
      assigned && assigned.tanggal === today
        ? assigned.peran_hari_ini
        : worker.peran_hari_ini || worker.base_role;
    map.set(key, {
      ...worker,
      key,
      peran_hari_ini: effectiveRole,
      tanggal: assigned?.tanggal || worker.tanggal,
      updated_at: assigned?.updated_at || worker.updated_at,
      updated_by: assigned?.updated_by || worker.updated_by,
      source: assigned?.source || worker.source,
    });
  }

  // 2. Gabungkan semua anggota Tim A (8 Orang) dari rotasi_mandor
  for (const member of data.rotasi_mandor?.anggota || []) {
    const key = (member.email || member.nama).trim().toLowerCase();
    if (!key) continue;
    const assigned = penugasanMap[key];
    const existing = map.get(key);
    const derivedFromMember: DailyFieldRole =
      member.peran_hari_ini || (member.is_mandor_aktif ? 'mandor' : member.peran_normal);
    const effectiveRole: DailyFieldRole =
      assigned && assigned.tanggal === today
        ? assigned.peran_hari_ini
        : derivedFromMember || existing?.peran_hari_ini || 'karyawan_lapangan';

    if (existing) {
      map.set(key, {
        ...existing,
        anggota_id: member.id,
        keahlian: member.keahlian || existing.keahlian,
        no_hp: member.no_hp || existing.no_hp,
        peran_hari_ini: effectiveRole,
        tanggal: assigned?.tanggal || member.tanggal_ditunjuk || existing.tanggal,
        updated_at: assigned?.updated_at || existing.updated_at,
        updated_by: assigned?.updated_by || existing.updated_by,
        source: assigned?.source || existing.source,
      });
    } else {
      map.set(key, {
        key,
        profile_id: member.profile_id,
        anggota_id: member.id,
        nama: member.nama,
        email: member.email,
        keahlian: member.keahlian,
        no_hp: member.no_hp,
        base_role: member.peran_normal,
        peran_hari_ini: effectiveRole,
        tanggal: assigned?.tanggal || member.tanggal_ditunjuk,
        updated_at: assigned?.updated_at,
        updated_by: assigned?.updated_by,
        source: assigned?.source,
      });
    }
  }

  // 3. Tambahkan entri penugasan_harian mandiri (mis. worker baru self-assign) jika belum ada
  for (const [key, entry] of Object.entries(penugasanMap)) {
    if (map.has(key)) continue;
    map.set(key, {
      key,
      profile_id: entry.profile_id,
      anggota_id: entry.anggota_id,
      nama: entry.nama,
      email: entry.email,
      keahlian: `Pekerja Lapangan · ${DAILY_FIELD_ROLE_LABELS[entry.peran_hari_ini]}`,
      base_role: 'karyawan_lapangan',
      peran_hari_ini: entry.peran_hari_ini,
      tanggal: entry.tanggal,
      updated_at: entry.updated_at,
      updated_by: entry.updated_by,
      source: entry.source,
    });
  }

  const order: Record<DailyFieldRole, number> = {
    mandor: 0,
    laden: 1,
    driver: 2,
    karyawan_lapangan: 3,
  };

  return Array.from(map.values()).sort((a, b) => {
    if (order[a.peran_hari_ini] !== order[b.peran_hari_ini]) {
      return order[a.peran_hari_ini] - order[b.peran_hari_ini];
    }
    return a.nama.localeCompare(b.nama, 'id-ID');
  });
}
