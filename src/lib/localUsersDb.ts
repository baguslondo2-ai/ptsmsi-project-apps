import {
  ALL_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS,
  normalizeRole,
  type AppDataset,
  type ModuleId,
  type OperationalModuleId,
  type UserProfile,
  type UserRole,
  OPERATIONAL_MODULES,
  OPERATIONAL_ROLES,
} from '../types';
import {
  createInitialAlatDibawa,
  createInitialInventarisFasilitas,
  createInitialLaporanLaden,
  createInitialManifestKeberangkatan,
  createInitialPengajuanAlat,
  createInitialProyekList,
  createInitialRotasiMandor,
} from '../utils/divisionSeeds';
import { buildFleetAlerts, createDefault12FleetUnits } from '../utils/fleetMaintenance';
import { isSupabaseConfigured, supabase } from './supabase';

export const USERS_DB_STORAGE_KEY = 'pt_smsi_users_db';
export const RBAC_DB_STORAGE_KEY = 'pt_smsi_rbac_db';
export const OPERATIONAL_DATA_STORAGE_KEY = 'pt_smsi_operational_data';

let memoryUsers: UserProfile[] | null = null;
let memoryRbac: Record<UserRole, ModuleId[]> = structuredClone(DEFAULT_ROLE_PERMISSIONS);

if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(USERS_DB_STORAGE_KEY);
    window.localStorage.removeItem(RBAC_DB_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

function getRelativeDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function createSeedUsers(): UserProfile[] {
  const now = new Date().toISOString();
  const demoPass = 'Smsi2026!';
  const defs: Record<UserRole, { email: string; nama: string; jabatan: string; karyawan_id?: string }> = {
    admin_aplikasi: { email: 'superadmin@smsi.co.id', nama: 'Super Admin PT SMSI', jabatan: 'Admin Aplikasi (Super Admin)' },
    direktur_utama: { email: 'dirut@smsi.co.id', nama: 'Adib Setiawan', jabatan: 'Direktur Utama (Executive Report View)' },
    direktur_teknik: { email: 'dirtek@smsi.co.id', nama: 'Ir. Bagus Pratama', jabatan: 'Direktur Teknik' },
    direktur_keuangan: { email: 'dirkeu@smsi.co.id', nama: 'Rina Maharani', jabatan: 'Direktur Keuangan' },
    admin_kantor: { email: 'admin@smsi.co.id', nama: 'Dewi Lestari', jabatan: 'Admin Kantor (Rekap Laporan)' },
    kepala_gudang: { email: 'kapgudang@smsi.co.id', nama: 'Budi Santoso', jabatan: 'Kepala Gudang' },
    staf_gudang: { email: 'stafgudang@smsi.co.id', nama: 'Andi Saputra', jabatan: 'Staf Gudang' },
    kepala_mandor: { email: 'kapmandor@smsi.co.id', nama: 'Hendra Wijaya', jabatan: 'Kepala Mandor' },
    mandor: { email: 'mandor@smsi.co.id', nama: 'Joko Susilo', jabatan: 'Mandor Aktif (Tim A)' },
    laden: { email: 'laden@smsi.co.id', nama: 'Slamet Riyadi', jabatan: 'Laden Lapangan' },
    karyawan_lapangan: { email: 'karyawan@smsi.co.id', nama: 'Ahmad Fauzi', jabatan: 'Karyawan Lapangan', karyawan_id: 'kar-02' },
    driver: { email: 'driver@smsi.co.id', nama: 'Dedi Kurniawan', jabatan: 'Driver Armada' },
  };
  return ALL_ROLES.map((role) => ({
    id: `usr-demo-${role}`,
    email: defs[role].email,
    nama_lengkap: defs[role].nama,
    role,
    jabatan: defs[role].jabatan,
    karyawan_id: defs[role].karyawan_id,
    status_akun: 'Aktif' as const,
    password_plain: role === 'admin_aplikasi' || role === 'admin_kantor' ? 'Admin2026!' : demoPass,
    created_at: now,
  }));
}

export function getLocalUsers(): UserProfile[] {
  if (!memoryUsers || memoryUsers.length === 0) {
    memoryUsers = createSeedUsers();
  }
  return memoryUsers;
}

export function saveLocalUsers(users: UserProfile[]): void {
  memoryUsers = Array.isArray(users) ? users : createSeedUsers();
}

export function syncLocalUsersFromServer(_serverUsers: UserProfile[]): void {
  // Sengaja dinonaktifkan: daftar pengguna RBAC tidak lagi disimpan ke localStorage
}

export function getLocalRbac(): Record<UserRole, ModuleId[]> {
  return {
    ...structuredClone(DEFAULT_ROLE_PERMISSIONS),
    ...memoryRbac,
    admin_aplikasi: [...DEFAULT_ROLE_PERMISSIONS.admin_aplikasi],
    admin_kantor: [...DEFAULT_ROLE_PERMISSIONS.admin_kantor],
    direktur_utama: [...DEFAULT_ROLE_PERMISSIONS.direktur_utama],
  };
}

export function saveLocalRbac(rbac: Record<UserRole, ModuleId[]>): void {
  memoryRbac = {
    ...structuredClone(DEFAULT_ROLE_PERMISSIONS),
    ...rbac,
    admin_aplikasi: [...DEFAULT_ROLE_PERMISSIONS.admin_aplikasi],
    admin_kantor: [...DEFAULT_ROLE_PERMISSIONS.admin_kantor],
    direktur_utama: [...DEFAULT_ROLE_PERMISSIONS.direktur_utama],
  };
}

function makeSpaToken(user: UserProfile): string {
  return `spa-session:${user.id}:${user.role}`;
}

function parseSpaTokenUserId(token?: string): string | null {
  if (!token || !token.startsWith('spa-session:')) return null;
  const parts = token.split(':');
  return parts[1] || null;
}

function createFallbackOperationalData(users: UserProfile[], rbac: Record<UserRole, ModuleId[]>): AppDataset {
  const now = new Date().toISOString();
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  return {
    rekening: [],
    arus_kas: [],
    kategori_pengeluaran: [
      { id: 'kat-1', nama: 'Jaringan', deskripsi: 'Biaya penarikan jaringan SUTM/SUTR', is_default: true },
      { id: 'kat-2', nama: 'Instalasi', deskripsi: 'Biaya instalasi gardu & panel', is_default: true },
      { id: 'kat-3', nama: 'Material', deskripsi: 'Pengadaan material proyek', is_default: true },
      { id: 'kat-4', nama: 'Makan & BBM', deskripsi: 'Uang makan dan BBM lapangan', is_default: true },
    ],
    pengeluaran: [],
    karyawan: [],
    makan_bbm: [],
    material: [],
    material_transaksi: [],
    armada: createDefault12FleetUnits(),
    servis_armada: [],
    payroll: [],
    piutang: [],
    audit_logs: [],
    pengaturan_absensi: {
      jam_masuk: '08:00',
      toleransi_terlambat_menit: 15,
      jam_pulang: '17:00',
      nama_lokasi: 'Kantor Pusat PT SMSI',
      latitude: -6.178306,
      longitude: 106.631889,
      radius_meter: 150,
      updated_at: now,
    },
    absensi: [],
    kinerja_karyawan: [
      {
        karyawan_id: 'kar-01',
        skor_produktivitas: 94,
        skor_k3_nota: 96,
        catatan_penilai: 'Kinerja sangat baik',
        updated_at: now,
      },
      {
        karyawan_id: 'kar-02',
        skor_produktivitas: 91,
        skor_k3_nota: 93,
        catatan_penilai: 'Patuh SOP K3',
        updated_at: now,
      },
    ],
    role_permissions: rbac,
    pending_user_count: users.filter((u) => u.status_akun === 'Pending').length,
    proyek: createInitialProyekList(),
    pengajuan_alat: createInitialPengajuanAlat(),
    inventaris_fasilitas: createInitialInventarisFasilitas(),
    rotasi_mandor: createInitialRotasiMandor(),
    laporan_laden: createInitialLaporanLaden(),
    manifest_keberangkatan: createInitialManifestKeberangkatan(),
    alat_dibawa: createInitialAlatDibawa(),
    log_pemakaian_armada: [],
    notifikasi: buildFleetAlerts(createDefault12FleetUnits()),
  };
}

function toSafeClientUser(u: UserProfile): UserProfile {
  const { password_plain: _removed, ...rest } = u;
  return rest;
}

export async function handleLocalFallback<T>(
  url: string,
  options?: {
    method?: string;
    token?: string;
    body?: unknown;
  }
): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase();
  const body = (options?.body || {}) as Record<string, unknown>;
  const users = getLocalUsers();
  const rbac = getLocalRbac();

  // 1. Demo Quick-Login
  if (url === '/api/auth/demo' && method === 'POST') {
    const role = body.role as UserRole;
    const found = users.find((u) => u.id === `usr-demo-${role}`) || users.find((u) => u.role === role);
    if (!found) {
      throw new Error('Akun demo untuk peran tersebut belum tersedia.');
    }
    if (found.status_akun !== 'Aktif') {
      throw new Error(
        `Akun ${found.nama_lengkap} berstatus ${found.status_akun}. Aktifkan melalui Admin Aplikasi terlebih dahulu.`
      );
    }
    const enforced: UserProfile =
      role === 'admin_kantor'
        ? { ...found, role: 'admin_kantor', peran_hari_ini: 'admin_kantor' }
        : { ...found, role };
    return {
      token: makeSpaToken(enforced),
      user: toSafeClientUser(enforced),
      role_permissions: rbac,
    } as T;
  }

  // 2. Manual Username/Email + Password Login (dengan fallback Supabase Auth jika terkoneksi)
  if (url === '/api/auth/login' && method === 'POST') {
    const cleanInput = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    if (!cleanInput || !pass) {
      throw new Error('Username/Email dan password wajib diisi.');
    }

    const found = users.find(
      (u) =>
        u.email.toLowerCase() === cleanInput ||
        (!cleanInput.includes('@') && u.email.toLowerCase().split('@')[0] === cleanInput)
    );

    if (found && (found.password_plain || '') === pass) {
      if (found.status_akun === 'Pending') {
        throw new Error('Pendaftaran akun Anda masih menunggu persetujuan Admin Aplikasi.');
      }
      if (found.status_akun === 'Ditolak') {
        throw new Error('Pendaftaran akun Anda ditolak oleh Admin Aplikasi.');
      }
      if (found.status_akun !== 'Aktif') {
        throw new Error('Akun Anda sedang dinonaktifkan oleh Admin Aplikasi.');
      }
      return {
        token: makeSpaToken(found),
        user: toSafeClientUser(found),
        role_permissions: rbac,
      } as T;
    }

    if (isSupabaseConfigured && supabase && cleanInput.includes('@')) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanInput,
        password: pass,
      });
      if (!error && data.user) {
        const mappedUser: UserProfile = found || {
          id: data.user.id,
          email: data.user.email || cleanInput,
          nama_lengkap:
            (data.user.user_metadata?.nama_lengkap as string) ||
            cleanInput.split('@')[0] ||
            'Pengguna PT SMSI',
          role: normalizeRole(data.user.user_metadata?.role),
          jabatan: (data.user.user_metadata?.jabatan as string) || 'Staf Operasional',
          status_akun: 'Aktif',
          created_at: data.user.created_at || new Date().toISOString(),
        };
        return {
          token: data.session?.access_token || makeSpaToken(mappedUser),
          user: toSafeClientUser(mappedUser),
          role_permissions: rbac,
        } as T;
      }
    }

    throw new Error('Username/Email atau password salah.');
  }

  // 3. Self-Registration
  if (url === '/api/auth/register' && method === 'POST') {
    const cleanName = String(body.nama_lengkap || '').trim();
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    const cleanJabatan = String(body.jabatan_diajukan || '').trim();

    if (!cleanName || !cleanEmail || !cleanJabatan || pass.length < 4) {
      throw new Error('Nama lengkap, username/email, jabatan, dan password wajib diisi.');
    }
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('Username / Email tersebut sudah terdaftar di sistem.');
    }
    const newUser: UserProfile = {
      id: `usr-${Date.now().toString(36)}`,
      email: cleanEmail,
      nama_lengkap: cleanName,
      role: 'karyawan_lapangan',
      jabatan: cleanJabatan,
      jabatan_diajukan: cleanJabatan,
      status_akun: 'Pending',
      password_plain: pass,
      created_at: new Date().toISOString(),
    };
    users.unshift(newUser);
    saveLocalUsers(users);
    return {
      message:
        'Pendaftaran berhasil dikirim. Akun Anda menunggu persetujuan & aktivasi dari Admin Aplikasi.',
    } as T;
  }

  // 4. Kelola Pengguna (GET / POST / PATCH / DELETE)
  if (url === '/api/users' && method === 'GET') {
    return { users, role_permissions: rbac } as T;
  }

  if (url === '/api/users' && method === 'POST') {
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    const role = (body.role as UserRole) || 'karyawan_lapangan';
    if (!cleanEmail || cleanEmail.length < 3 || /\s/.test(cleanEmail)) {
      throw new Error('Username / Email minimal 3 karakter tanpa spasi.');
    }
    if (!pass || pass.length < 4) {
      throw new Error('Password minimal 4 karakter.');
    }
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('Username / Email sudah terdaftar.');
    }
    const newUser: UserProfile = {
      id: `usr-${Date.now().toString(36)}`,
      email: cleanEmail,
      nama_lengkap: String(body.nama_lengkap || '').trim() || cleanEmail,
      role,
      jabatan: String(body.jabatan || '').trim() || ROLE_LABELS[role],
      status_akun: body.status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      password_plain: pass,
      created_at: new Date().toISOString(),
    };
    users.unshift(newUser);
    saveLocalUsers(users);
    return { user: newUser } as T;
  }

  if (url.startsWith('/api/users/') && method === 'PATCH') {
    const id = url.replace('/api/users/', '');
    const target = users.find((u) => u.id === id);
    if (!target) throw new Error('Pengguna tidak ditemukan.');

    if (body.action === 'APPROVE') {
      if (body.role) target.role = body.role as UserRole;
      if (body.jabatan) target.jabatan = String(body.jabatan).trim();
      target.status_akun = 'Aktif';
    } else if (body.action === 'REJECT') {
      target.status_akun = 'Ditolak';
    } else {
      if (body.email !== undefined) {
        const cleanEmail = String(body.email).trim().toLowerCase();
        if (!cleanEmail || cleanEmail.length < 3 || /\s/.test(cleanEmail)) {
          throw new Error('Username / Email minimal 3 karakter tanpa spasi.');
        }
        if (users.some((u) => u.id !== target.id && u.email.toLowerCase() === cleanEmail)) {
          throw new Error('Username / Email sudah digunakan oleh akun lain.');
        }
        target.email = cleanEmail;
      }
      if (body.password !== undefined && String(body.password).length > 0) {
        if (String(body.password).length < 4) {
          throw new Error('Password baru minimal 4 karakter.');
        }
        target.password_plain = String(body.password);
      }
      if (body.nama_lengkap) target.nama_lengkap = String(body.nama_lengkap).trim();
      if (body.jabatan) target.jabatan = String(body.jabatan).trim();
      if (body.role) target.role = body.role as UserRole;
      if (body.status_akun === 'Aktif' || body.status_akun === 'Nonaktif') {
        target.status_akun = body.status_akun;
      }
    }
    saveLocalUsers(users);
    return { user: target } as T;
  }

  if (url.startsWith('/api/users/') && method === 'DELETE') {
    const id = url.replace('/api/users/', '');
    const actorId = parseSpaTokenUserId(options?.token);
    if (actorId && actorId === id) {
      throw new Error('Tidak dapat menghapus akun Admin Aplikasi yang sedang aktif login.');
    }
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('Pengguna tidak ditemukan.');
    users.splice(idx, 1);
    saveLocalUsers(users);
    return { deletedId: id } as T;
  }

  // 5. RBAC Matrix
  if (url === '/api/rbac' && method === 'PUT') {
    const incoming = body.role_permissions as Partial<Record<UserRole, ModuleId[]>> | undefined;
    if (incoming) {
      const next = getLocalRbac();
      for (const r of OPERATIONAL_ROLES) {
        if (Array.isArray(incoming[r])) {
          next[r] = incoming[r]!.filter((m): m is OperationalModuleId =>
            OPERATIONAL_MODULES.includes(m as OperationalModuleId)
          );
        }
      }
      next.admin_aplikasi = [...DEFAULT_ROLE_PERMISSIONS.admin_aplikasi];
      next.admin_kantor = [...DEFAULT_ROLE_PERMISSIONS.admin_kantor];
      next.direktur_utama = [...DEFAULT_ROLE_PERMISSIONS.direktur_utama];
      saveLocalRbac(next);
      return { role_permissions: next } as T;
    }
  }

  if (url === '/api/driver/pilih-armada' && method === 'POST') {
    const armadaId = String(body.armada_id || '').trim();
    const cleanDate = String(body.tanggal || new Date().toISOString().slice(0, 10));
    const actorId = parseSpaTokenUserId(options?.token);
    const targetUser = users.find((u) => u.id === actorId) || users.find((u) => u.role === 'driver');
    if (targetUser) {
      targetUser.armada_aktif_id = armadaId;
      targetUser.tanggal_armada_aktif = cleanDate;
      saveLocalUsers(users);
    }
    return {
      success: true,
      armada_aktif_id: armadaId,
      tanggal_armada_aktif: cleanDate,
      user: targetUser ? toSafeClientUser(targetUser) : undefined,
    } as T;
  }

  if (url === '/api/driver/selesai-armada' && method === 'POST') {
    const actorId = parseSpaTokenUserId(options?.token);
    const targetUser = users.find((u) => u.id === actorId) || users.find((u) => u.role === 'driver');
    if (targetUser) {
      targetUser.armada_aktif_id = undefined;
      targetUser.tanggal_armada_aktif = undefined;
      saveLocalUsers(users);
    }
    return {
      success: true,
      user: targetUser ? toSafeClientUser(targetUser) : undefined,
    } as T;
  }

  // 6. Dataset Operasional Fallback (hanya saat Supabase belum dikonfigurasi / mode offline lokal)
  if (url === '/api/data' && method === 'GET') {
    if (isSupabaseConfigured) {
      throw new Error('Mode lokal dinonaktifkan saat Supabase Cloud aktif.');
    }
    try {
      const cachedRaw = window.localStorage.getItem(OPERATIONAL_DATA_STORAGE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as AppDataset;
        return {
          ...cached,
          role_permissions: rbac,
          pending_user_count: users.filter((u) => u.status_akun === 'Pending').length,
        } as T;
      }
    } catch {
      // Ignore parse error and fall back to seed
    }
    const seeded = createFallbackOperationalData(users, rbac);
    return seeded as T;
  }

  throw new Error('Layanan API sedang berjalan dalam mode offline/statis.');
}
