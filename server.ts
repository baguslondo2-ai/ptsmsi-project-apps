import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  ALL_ROLES,
  DAILY_FIELD_ROLE_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
  OPERATIONAL_MODULES,
  OPERATIONAL_ROLES,
  ROLE_LABELS,
  isFieldWorkerRole,
  isFullAccessRole,
  isDirectorRole,
  normalizeDailyFieldRole,
  normalizeRole,
  type AlatDibawaItem,
  type AlatDibawaKondisi,
  type AlatDibawaLog,
  type AlatDibawaStatus,
  type DailyFieldRole,
  type FieldWorkerAssignment,
  type ManifestKeberangkatan,
  type ManifestStatus,
  type ModuleId,
  type OperationalModuleId,
  type PenugasanHarianEntry,
  type UserProfile,
  type UserRole,
} from './src/types/index.ts';
import {
  UPLOADS_DIR,
  appendAuditLog,
  ensureDirectories,
  hashPassword,
  loadDatabase,
  recordCashFlow,
  saveDatabase,
  verifyPassword,
  type DatabaseState,
  type StoredUser,
} from './server/store.ts';
import { calculateHaversineDistanceMeters } from './src/utils/geofencing.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VALID_ROLES: UserRole[] = [...ALL_ROLES];

function signToken(payload: { userId: string; role: UserRole; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): { userId: string; role: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function toSafeUser(u: StoredUser): UserProfile {
  return {
    id: u.id,
    email: u.email,
    nama_lengkap: u.nama_lengkap,
    role: u.role,
    jabatan: u.jabatan,
    jabatan_diajukan: u.jabatan_diajukan,
    status_akun: u.status_akun || 'Aktif',
    karyawan_id: u.karyawan_id,
    foto_profil_url: u.foto_profil_url,
    peran_hari_ini: u.role === 'admin_kantor' ? 'admin_kantor' : u.peran_hari_ini,
    created_at: u.created_at,
  };
}

function toAdminManagedUser(u: StoredUser): UserProfile {
  return {
    ...toSafeUser(u),
    password_plain: u.password_plain || '',
  };
}

function getWibNow(): { tanggal: string; jam: string; totalMinutes: number } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    tanggal: `${map.year}-${map.month}-${map.day}`,
    jam: `${hour}:${map.minute}:${map.second}`,
    totalMinutes: Number(hour) * 60 + Number(map.minute),
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

function ensureLinkedKaryawan(db: DatabaseState, user: StoredUser): string {
  if (user.karyawan_id) {
    const foundById = db.karyawan.find((k) => k.id === user.karyawan_id);
    if (foundById) return foundById.id;
  }
  const byName = db.karyawan.find(
    (k) => k.nama.trim().toLowerCase() === user.nama_lengkap.trim().toLowerCase()
  );
  if (byName) {
    user.karyawan_id = byName.id;
    if (user.foto_profil_url && !byName.foto_profil_url) {
      byName.foto_profil_url = user.foto_profil_url;
    }
    return byName.id;
  }
  const newKarId = `kar-${crypto.randomUUID().slice(0, 6)}`;
  const nextNum = String(db.karyawan.length + 1).padStart(3, '0');
  db.karyawan.push({
    id: newKarId,
    nik: `SMSI-${nextNum}`,
    nama: user.nama_lengkap,
    jabatan: user.jabatan || 'Teknisi Lapangan PLN',
    divisi: 'Operasional Jaringan',
    no_hp: '-',
    gaji_pokok: 4500000,
    status_aktif: true,
    foto_profil_url: user.foto_profil_url,
    created_at: new Date().toISOString(),
  });
  db.kinerja_karyawan.push({
    karyawan_id: newKarId,
    skor_produktivitas: 85,
    skor_k3_nota: 85,
    catatan_penilai: 'Karyawan baru terdaftar',
    updated_at: new Date().toISOString(),
  });
  user.karyawan_id = newKarId;
  return newKarId;
}

interface AuthedRequest extends express.Request {
  currentUser?: StoredUser;
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthedRequest, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sesi tidak valid. Silakan login terlebih dahulu.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesi telah berakhir atau tidak sah.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === payload.userId);
    if (!user) {
      res.status(401).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (user.status_akun !== 'Aktif') {
      res.status(403).json({ error: 'Akun Anda tidak aktif. Hubungi Admin Aplikasi.' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      res.status(403).json({
        error: `Akses ditolak. Fitur ini memerlukan peran: ${allowedRoles.map((r) => ROLE_LABELS[r]).join(', ')}.`,
      });
      return;
    }
    req.currentUser = user;
    next();
  };
}

function requireModuleAccess(moduleId: OperationalModuleId, fallbackRoles: UserRole[]) {
  return (req: AuthedRequest, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sesi tidak valid. Silakan login terlebih dahulu.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesi telah berakhir atau tidak sah.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === payload.userId);
    if (!user || user.status_akun !== 'Aktif') {
      res.status(403).json({ error: 'Akun tidak ditemukan atau tidak aktif.' });
      return;
    }
    const userRole = normalizeRole(user.role);
    const dynamicAllowed = db.role_permissions?.[userRole] || DEFAULT_ROLE_PERMISSIONS[userRole];
    const hasAccess =
      isFullAccessRole(userRole) ||
      dynamicAllowed.includes(moduleId) ||
      fallbackRoles.includes(userRole);
    if (!dynamicAllowed.includes(moduleId) && !isFullAccessRole(userRole)) {
      res.status(403).json({
        error: `Akses ke modul ini dinonaktifkan pada konfigurasi RBAC untuk peran ${ROLE_LABELS[userRole]}.`,
      });
      return;
    }
    if (!hasAccess) {
      res.status(403).json({ error: 'Akses modul ditolak.' });
      return;
    }
    req.currentUser = user;
    next();
  };
}

async function startServer() {
  ensureDirectories();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Health & Bootstrap Status
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDatabase();
    res.json({
      needsBootstrap: db.users.length === 0,
      userCount: db.users.length,
    });
  });

  // First-Run Bootstrap: Create Direktur Utama (+ optional 4 role accounts for testing RBAC)
  app.post('/api/auth/bootstrap', (req, res) => {
    const db = loadDatabase();
    if (db.users.length > 0) {
      res.status(403).json({ error: 'Sistem sudah diaktivasi sebelumnya.' });
      return;
    }
    const { email, password, nama_lengkap, createRoleAccounts } = req.body as {
      email?: string;
      password?: string;
      nama_lengkap?: string;
      createRoleAccounts?: boolean;
    };
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(nama_lengkap || '').trim() || 'Adib Setiawan';
    if (!cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const now = new Date().toISOString();
    const { salt, hash } = hashPassword(password);
    const directorUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: cleanEmail,
      nama_lengkap: cleanName,
      role: 'direktur_utama',
      jabatan: 'Direktur Utama',
      status_akun: 'Aktif',
      created_at: now,
      password_salt: salt,
      password_hash: hash,
    };
    db.users.push(directorUser);

    if (createRoleAccounts) {
      const domain = cleanEmail.split('@')[1] || 'smsi.co.id';
      const roleTemplates: Array<{ prefix: string; nama: string; role: UserRole; jabatan: string }> = [
        { prefix: 'dirkeu', nama: 'Rina Wijaya', role: 'direktur_keuangan', jabatan: 'Direktur Keuangan' },
        { prefix: 'dirtek', nama: 'Ir. Bagus Pratama', role: 'manager_teknik', jabatan: 'Manager Teknik' },
        { prefix: 'kapmandor', nama: 'Budi Santoso', role: 'staf_teknik', jabatan: 'Staf Teknik' },
        { prefix: 'kapgudang', nama: 'Siti Aminah', role: 'kepala_gudang', jabatan: 'Kepala Gudang' },
      ];
      for (const tpl of roleTemplates) {
        const subEmail = `${tpl.prefix}@${domain}`;
        if (subEmail !== cleanEmail) {
          const creds = hashPassword(password);
          db.users.push({
            id: `usr-${crypto.randomUUID().slice(0, 8)}`,
            email: subEmail,
            nama_lengkap: tpl.nama,
            role: tpl.role,
            jabatan: tpl.jabatan,
            status_akun: 'Aktif',
            created_at: now,
            password_salt: creds.salt,
            password_hash: creds.hash,
          });
        }
      }
    }

    appendAuditLog(
      db,
      directorUser,
      'CREATE',
      'Sistem Autentikasi',
      directorUser.id,
      `Aktivasi awal akun Direktur Utama (${directorUser.email})`
    );
    saveDatabase(db);

    const token = signToken({
      userId: directorUser.id,
      role: directorUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });
    res.status(201).json({
      token,
      user: toSafeUser(directorUser),
      createdAccounts: db.users.map(toSafeUser),
    });
  });

  // Self-Registration (Pendaftaran Mandiri -> status Pending menunggu persetujuan Admin Aplikasi)
  app.post('/api/auth/register', (req, res) => {
    const { nama_lengkap, email, password, jabatan_diajukan } = req.body as {
      nama_lengkap?: string;
      email?: string;
      password?: string;
      jabatan_diajukan?: string;
    };
    const cleanName = String(nama_lengkap || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanJabatan = String(jabatan_diajukan || '').trim();

    if (!cleanName || !cleanEmail || !cleanEmail.includes('@') || !cleanJabatan) {
      res.status(400).json({ error: 'Nama lengkap, email valid, dan jabatan wajib diisi.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const db = loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar di sistem.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const pendingUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: cleanEmail,
      nama_lengkap: cleanName,
      role: 'karyawan_lapangan',
      jabatan: cleanJabatan,
      jabatan_diajukan: cleanJabatan,
      status_akun: 'Pending',
      created_at: new Date().toISOString(),
      password_salt: salt,
      password_hash: hash,
      password_plain: password,
    };
    db.users.unshift(pendingUser);
    appendAuditLog(
      db,
      { id: pendingUser.id, nama_lengkap: pendingUser.nama_lengkap, role: 'karyawan_lapangan' },
      'CREATE',
      'Pendaftaran Mandiri',
      pendingUser.id,
      `Pendaftaran akun baru dari ${pendingUser.nama_lengkap} (${cleanJabatan}) — Menunggu persetujuan Admin Kantor`
    );
    saveDatabase(db);
    res.status(201).json({
      message: 'Pendaftaran berhasil dikirim. Akun Anda menunggu persetujuan & aktivasi dari Admin Aplikasi.',
    });
  });

  // Demo Quick-Login (1-Klik Masuk untuk 6 Peran RBAC termasuk Adib Setiawan & Admin Aplikasi)
  app.post('/api/auth/demo', (req, res) => {
    const { role } = req.body as { role?: UserRole };
    if (!role || !VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'Peran demo tidak valid.' });
      return;
    }

    const demoDirectory: Record<
      UserRole,
      { email: string; nama: string; jabatan: string; karyawan_id?: string }
    > = {
      admin_aplikasi: { email: 'superadmin@smsi.co.id', nama: 'Super Admin PT SMSI', jabatan: 'Admin Aplikasi (Super Admin)' },
      direktur_utama: { email: 'dirut@smsi.co.id', nama: 'Adib Setiawan', jabatan: 'Direktur Utama (Executive Report View)' },
      manager_teknik: { email: 'dirtek@smsi.co.id', nama: 'Ir. Bagus Pratama', jabatan: 'Manager Teknik' },
      direktur_keuangan: { email: 'dirkeu@smsi.co.id', nama: 'Rina Wijaya', jabatan: 'Direktur Keuangan' },
      admin_kantor: { email: 'admin@smsi.co.id', nama: 'Admin Kantor PT SMSI', jabatan: 'Admin Kantor (Rekap Laporan)' },
      kepala_gudang: { email: 'kapgudang@smsi.co.id', nama: 'Siti Aminah', jabatan: 'Kepala Gudang' },
      staf_gudang: { email: 'stafgudang@smsi.co.id', nama: 'Rizky Maulana', jabatan: 'Staf Gudang' },
      staf_teknik: { email: 'kapmandor@smsi.co.id', nama: 'Budi Santoso', jabatan: 'Staf Teknik' },
      mandor: { email: 'mandor@smsi.co.id', nama: 'Eko Saputra', jabatan: 'Mandor Lapangan' },
      laden: { email: 'laden@smsi.co.id', nama: 'Joko Susilo', jabatan: 'Laden Lapangan' },
      karyawan_lapangan: { email: 'karyawan@smsi.co.id', nama: 'Rahmat Hidayat', jabatan: 'Karyawan Lapangan', karyawan_id: 'kar-02' },
      driver: { email: 'driver@smsi.co.id', nama: 'Hendra Wijaya', jabatan: 'Driver Armada' },
    };

    const db = loadDatabase();
    const tpl = demoDirectory[role];
    let user = db.users.find((u) => u.id === `usr-demo-${role}`) || db.users.find((u) => u.role === role);

    if (!user) {
      const randomSeed = crypto.randomBytes(16).toString('hex');
      const { salt, hash } = hashPassword(randomSeed);
      user = {
        id: `usr-demo-${role}`,
        email: tpl.email,
        nama_lengkap: tpl.nama,
        role,
        jabatan: tpl.jabatan,
        karyawan_id: tpl.karyawan_id,
        status_akun: 'Aktif',
        created_at: new Date().toISOString(),
        password_salt: salt,
        password_hash: hash,
      };
      db.users.push(user);
    }

    if (user.status_akun !== 'Aktif') {
      res.status(403).json({
        error: `Akun ${user.nama_lengkap} berstatus ${user.status_akun}. Aktifkan melalui Admin Aplikasi terlebih dahulu.`,
      });
      return;
    }

    if (role === 'admin_kantor') {
      user.role = 'admin_kantor';
      user.peran_hari_ini = 'admin_kantor';
    }

    appendAuditLog(
      db,
      user,
      'LOGIN',
      'Autentikasi',
      user.id,
      `${user.nama_lengkap} (${ROLE_LABELS[user.role]}) masuk melalui Demo Quick-Login`
    );
    saveDatabase(db);

    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });
    res.json({
      token,
      user: toSafeUser(user),
      role_permissions: db.role_permissions,
    });
  });

  // Login (mendukung Email atau Username)
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanInput = String(email || '').trim().toLowerCase();
    if (!cleanInput || !password) {
      res.status(400).json({ error: 'Username/Email dan password wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === cleanInput ||
        (!cleanInput.includes('@') && u.email.toLowerCase().split('@')[0] === cleanInput)
    );
    if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
      res.status(401).json({ error: 'Username/Email atau password salah.' });
      return;
    }
    if (user.status_akun === 'Pending') {
      res.status(403).json({ error: 'Pendaftaran akun Anda masih menunggu persetujuan Admin Aplikasi.' });
      return;
    }
    if (user.status_akun === 'Ditolak') {
      res.status(403).json({ error: 'Pendaftaran akun Anda ditolak oleh Admin Aplikasi.' });
      return;
    }
    if (user.status_akun !== 'Aktif') {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Admin Aplikasi.' });
      return;
    }

    appendAuditLog(db, user, 'LOGIN', 'Autentikasi', user.id, `${user.nama_lengkap} (${ROLE_LABELS[user.role]}) masuk ke sistem`);
    saveDatabase(db);

    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });
    res.json({
      token,
      user: toSafeUser(user),
      role_permissions: db.role_permissions,
    });
  });

  // Current user profile
  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    res.json({ user: toSafeUser(req.currentUser!), role_permissions: db.role_permissions });
  });

  // --- KELOLA PENGGUNA & RBAC (ADMIN APLIKASI / SUPER ADMIN) ---
  app.get('/api/users', requireAuth(['admin_aplikasi', 'admin_kantor']), (_req, res) => {
    const db = loadDatabase();
    res.json({
      users: db.users.map(toAdminManagedUser),
      role_permissions: db.role_permissions,
    });
  });

  app.post('/api/users', requireAuth(['admin_aplikasi']), (req: AuthedRequest, res) => {
    const { email, password, nama_lengkap, role, jabatan, status_akun } = req.body as {
      email?: string;
      password?: string;
      nama_lengkap?: string;
      role?: UserRole;
      jabatan?: string;
      status_akun?: 'Aktif' | 'Nonaktif';
    };
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || cleanEmail.length < 3 || /\s/.test(cleanEmail)) {
      res.status(400).json({ error: 'Username / Email minimal 3 karakter tanpa spasi.' });
      return;
    }
    if (!password || password.length < 4) {
      res.status(400).json({ error: 'Password minimal 4 karakter.' });
      return;
    }
    if (!role || !VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      return;
    }
    const db = loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'Username / Email sudah terdaftar.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: cleanEmail,
      nama_lengkap: String(nama_lengkap || '').trim() || cleanEmail,
      role,
      jabatan: String(jabatan || '').trim() || ROLE_LABELS[role],
      status_akun: status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      created_at: new Date().toISOString(),
      password_salt: salt,
      password_hash: hash,
      password_plain: password,
    };
    if (role === 'karyawan_lapangan' || role === 'laden' || role === 'driver' || role === 'mandor') {
      ensureLinkedKaryawan(db, newUser);
    }
    db.users.unshift(newUser);
    appendAuditLog(
      db,
      req.currentUser!,
      'CREATE',
      'Kelola Pengguna & RBAC',
      newUser.id,
      `Tambah manual pengguna ${newUser.nama_lengkap} (${ROLE_LABELS[newUser.role]} · ${newUser.status_akun})`
    );
    saveDatabase(db);
    res.status(201).json({ user: toAdminManagedUser(newUser) });
  });

  app.patch('/api/users/:id', requireAuth(['admin_aplikasi']), (req: AuthedRequest, res) => {
    const { nama_lengkap, email, password, jabatan, role, status_akun, action } = req.body as {
      nama_lengkap?: string;
      email?: string;
      password?: string;
      jabatan?: string;
      role?: UserRole;
      status_akun?: 'Aktif' | 'Nonaktif' | 'Pending' | 'Ditolak';
      action?: 'APPROVE' | 'REJECT';
    };
    const db = loadDatabase();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    if (action === 'APPROVE') {
      if (role && VALID_ROLES.includes(role)) target.role = role;
      if (jabatan) target.jabatan = String(jabatan).trim();
      target.status_akun = 'Aktif';
      if (target.role === 'karyawan_lapangan' || target.role === 'laden' || target.role === 'driver' || target.role === 'mandor') {
        ensureLinkedKaryawan(db, target);
      }
      appendAuditLog(
        db,
        req.currentUser!,
        'APPROVE',
        'Kelola Pengguna & RBAC',
        target.id,
        `Terima & aktifkan pendaftaran ${target.nama_lengkap} sebagai ${ROLE_LABELS[target.role]}`
      );
      saveDatabase(db);
      res.json({ user: toAdminManagedUser(target) });
      return;
    }

    if (action === 'REJECT') {
      target.status_akun = 'Ditolak';
      appendAuditLog(
        db,
        req.currentUser!,
        'REJECT',
        'Kelola Pengguna & RBAC',
        target.id,
        `Tolak pendaftaran akun ${target.nama_lengkap} (${target.email})`
      );
      saveDatabase(db);
      res.json({ user: toAdminManagedUser(target) });
      return;
    }

    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!cleanEmail || cleanEmail.length < 3 || /\s/.test(cleanEmail)) {
        res.status(400).json({ error: 'Username / Email minimal 3 karakter tanpa spasi.' });
        return;
      }
      if (db.users.some((u) => u.id !== target.id && u.email.toLowerCase() === cleanEmail)) {
        res.status(409).json({ error: 'Username / Email sudah digunakan oleh akun lain.' });
        return;
      }
      target.email = cleanEmail;
    }

    if (password !== undefined && String(password).length > 0) {
      if (String(password).length < 4) {
        res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
        return;
      }
      const creds = hashPassword(String(password));
      target.password_salt = creds.salt;
      target.password_hash = creds.hash;
      target.password_plain = String(password);
    }

    if (nama_lengkap && nama_lengkap.trim()) target.nama_lengkap = nama_lengkap.trim();
    if (jabatan && jabatan.trim()) target.jabatan = jabatan.trim();
    if (role && VALID_ROLES.includes(role)) target.role = role;
    if (target.role === 'karyawan_lapangan' || target.role === 'laden' || target.role === 'driver' || target.role === 'mandor') {
      ensureLinkedKaryawan(db, target);
    }
    if (status_akun && (status_akun === 'Aktif' || status_akun === 'Nonaktif')) {
      if (target.id === req.currentUser!.id && status_akun === 'Nonaktif') {
        res.status(400).json({ error: 'Tidak dapat menonaktifkan akun Admin Aplikasi yang sedang aktif login.' });
        return;
      }
      target.status_akun = status_akun;
    }

    appendAuditLog(
      db,
      req.currentUser!,
      'UPDATE',
      'Kelola Pengguna & RBAC',
      target.id,
      `Perbarui akun ${target.nama_lengkap} (${ROLE_LABELS[target.role]} · ${target.status_akun})`
    );
    saveDatabase(db);
    res.json({ user: toAdminManagedUser(target) });
  });

  app.delete('/api/users/:id', requireAuth(['admin_aplikasi']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const target = db.users[idx];
    if (target.id === req.currentUser!.id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun Admin Aplikasi yang sedang aktif login.' });
      return;
    }
    db.users.splice(idx, 1);
    appendAuditLog(
      db,
      req.currentUser!,
      'DELETE',
      'Kelola Pengguna & RBAC',
      target.id,
      `Hapus akun pengguna ${target.nama_lengkap} (${target.email})`
    );
    saveDatabase(db);
    res.json({ deletedId: target.id });
  });

  app.put('/api/rbac', requireAuth(['admin_aplikasi']), (req: AuthedRequest, res) => {
    const { role_permissions } = req.body as {
      role_permissions?: Partial<Record<UserRole, ModuleId[]>>;
    };
    if (!role_permissions || typeof role_permissions !== 'object') {
      res.status(400).json({ error: 'Payload konfigurasi RBAC tidak valid.' });
      return;
    }

    const db = loadDatabase();
    for (const r of OPERATIONAL_ROLES) {
      const requested = role_permissions[r];
      if (Array.isArray(requested)) {
        const sanitized = requested.filter((m): m is OperationalModuleId =>
          OPERATIONAL_MODULES.includes(m as OperationalModuleId)
        );
        db.role_permissions[r] = Array.from(new Set(sanitized));
      }
    }
    db.role_permissions.admin_aplikasi = [...DEFAULT_ROLE_PERMISSIONS.admin_aplikasi];
    db.role_permissions.admin_kantor = [...DEFAULT_ROLE_PERMISSIONS.admin_kantor];
    db.role_permissions.direktur_utama = [...DEFAULT_ROLE_PERMISSIONS.direktur_utama];

    appendAuditLog(
      db,
      req.currentUser!,
      'UPDATE',
      'Matriks RBAC',
      'rbac-config',
      'Menyimpan pembaruan matriks hak akses RBAC untuk seluruh peran operasional'
    );
    saveDatabase(db);
    res.json({ role_permissions: db.role_permissions });
  });

  // Safe image upload for receipt photos (Foto Nota)
  app.post('/api/upload', requireAuth(), (req: AuthedRequest, res) => {
    const { dataUrl } = req.body as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'File gambar tidak ditemukan.' });
      return;
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WEBP.' });
      return;
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran foto nota maksimal 5 MB.' });
      return;
    }
    const filename = `nota-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Path file tidak valid.' });
      return;
    }
    fs.writeFileSync(resolved, buffer);
    res.status(201).json({ url: `/api/uploads/${filename}` });
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Get full dataset filtered dynamically by RBAC permissions
  app.get('/api/data', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const role = normalizeRole(req.currentUser!.role);
    const allowedModules = db.role_permissions?.[role] || DEFAULT_ROLE_PERMISSIONS[role];
    const canView = (mod: OperationalModuleId) =>
      isFullAccessRole(role) || role === 'direktur_utama' || role === 'admin_kantor' || allowedModules.includes(mod);

    const pendingUserCount =
      role === 'admin_aplikasi' || role === 'admin_kantor'
        ? db.users.filter((u) => u.status_akun === 'Pending').length
        : 0;

    const myKaryawanId =
      req.currentUser!.karyawan_id ||
      db.karyawan.find(
        (k) => k.nama.trim().toLowerCase() === req.currentUser!.nama_lengkap.trim().toLowerCase()
      )?.id;

    const isEmployeeScopedOnly =
      (role === 'karyawan_lapangan' || role === 'laden' || role === 'driver') &&
      !canView('dashboard') &&
      !canView('payroll');

    const canViewAllPerformance =
      isFullAccessRole(role) || isDirectorRole(role) || role === 'admin_kantor' || canView('dashboard');

    const dataset = {
      rekening: isEmployeeScopedOnly ? [] : db.rekening,
      arus_kas: canView('dashboard') || canView('arus_kas') ? db.arus_kas : [],
      kategori_pengeluaran: db.kategori_pengeluaran,
      pengeluaran: isEmployeeScopedOnly ? [] : db.pengeluaran,
      karyawan: isEmployeeScopedOnly
        ? db.karyawan.filter((k) => k.id === myKaryawanId)
        : db.karyawan,
      makan_bbm: isEmployeeScopedOnly
        ? db.makan_bbm.filter((m) => m.karyawan_id === myKaryawanId)
        : db.makan_bbm,
      material: isEmployeeScopedOnly ? [] : db.material,
      material_transaksi: isEmployeeScopedOnly ? [] : db.material_transaksi,
      armada: isEmployeeScopedOnly && role !== 'driver' && req.currentUser!.peran_hari_ini !== 'driver' ? [] : db.armada,
      servis_armada: isEmployeeScopedOnly && role !== 'driver' && req.currentUser!.peran_hari_ini !== 'driver' ? [] : db.servis_armada,
      payroll:
        canView('payroll') &&
        (isFullAccessRole(role) ||
          role === 'direktur_utama' ||
          role === 'direktur_keuangan' ||
          role === 'admin_kantor')
          ? db.payroll
          : myKaryawanId
            ? db.payroll.filter((p) => p.karyawan_id === myKaryawanId)
            : [],
      piutang: canView('dashboard') || canView('piutang') ? db.piutang : [],
      audit_logs:
        canView('dashboard') || isFullAccessRole(role)
          ? db.audit_logs
          : db.audit_logs.filter((a) => a.user_id === req.currentUser!.id),
      pengaturan_absensi: db.pengaturan_absensi,
      absensi: canViewAllPerformance
        ? db.absensi
        : myKaryawanId
          ? db.absensi.filter((a) => a.karyawan_id === myKaryawanId)
          : [],
      kinerja_karyawan: canViewAllPerformance
        ? db.kinerja_karyawan
        : myKaryawanId
          ? db.kinerja_karyawan.filter((k) => k.karyawan_id === myKaryawanId)
          : [],
      role_permissions: db.role_permissions,
      pending_user_count: pendingUserCount,
      proyek: db.proyek || [],
      pengajuan_alat: db.pengajuan_alat || [],
      inventaris_fasilitas: db.inventaris_fasilitas || [],
      rotasi_mandor: db.rotasi_mandor,
      laporan_laden: db.laporan_laden || [],
      manifest_keberangkatan: db.manifest_keberangkatan || [],
      alat_dibawa: db.alat_dibawa || [],
      notifikasi: db.notifikasi || [],
      pekerja_lapangan: (() => {
        const canViewAllWorkers =
          isFullAccessRole(role) ||
          role === 'admin_kantor' ||
          role === 'direktur_utama' ||
          role === 'staf_teknik' ||
          role === 'manager_teknik' ||
          role === 'mandor' ||
          role === 'driver';
        const penugasanMap = db.rotasi_mandor?.penugasan_harian || {};
        const today = getWibNow().tanggal;
        const list: FieldWorkerAssignment[] = [];
        const seen = new Set<string>();
        for (const u of db.users) {
          if (u.status_akun !== 'Aktif' || !isFieldWorkerRole(u.role)) continue;
          if (!canViewAllWorkers && u.id !== req.currentUser!.id) continue;
          const key = (u.email || u.id).trim().toLowerCase();
          seen.add(key);
          const assigned = penugasanMap[key];
          list.push({
            key,
            profile_id: u.id,
            nama: u.nama_lengkap,
            email: u.email,
            keahlian: u.jabatan || DAILY_FIELD_ROLE_LABELS[u.role],
            base_role: u.role,
            peran_hari_ini:
              assigned && assigned.tanggal === today
                ? assigned.peran_hari_ini
                : u.peran_hari_ini && u.peran_hari_ini !== 'admin_kantor'
                  ? u.peran_hari_ini
                  : u.role,
            tanggal: assigned?.tanggal,
            updated_at: assigned?.updated_at,
            updated_by: assigned?.updated_by,
            source: assigned?.source,
          });
        }
        if (canViewAllWorkers) {
          for (const member of db.rotasi_mandor?.anggota || []) {
            const key = (member.email || member.nama).trim().toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            const assigned = penugasanMap[key];
            list.push({
              key,
              profile_id: member.profile_id,
              anggota_id: member.id,
              nama: member.nama,
              email: member.email,
              keahlian: member.keahlian,
              no_hp: member.no_hp,
              base_role: member.peran_normal,
              peran_hari_ini:
                assigned && assigned.tanggal === today
                  ? assigned.peran_hari_ini
                  : member.peran_hari_ini || (member.is_mandor_aktif ? 'mandor' : member.peran_normal),
              tanggal: assigned?.tanggal || member.tanggal_ditunjuk,
              updated_at: assigned?.updated_at,
              updated_by: assigned?.updated_by,
              source: assigned?.source,
            });
          }
        }
        return list;
      })(),
    };
    res.json(dataset);
  });

  // --- MODUL 2: REKENING & ARUS KAS ---
  app.post('/api/rekening', requireModuleAccess('arus_kas', ['direktur_utama', 'direktur_keuangan']), (req: AuthedRequest, res) => {
    const { nama_bank, nomor_rekening, saldo_awal } = req.body as {
      nama_bank?: string;
      nomor_rekening?: string;
      saldo_awal?: number;
    };
    const cleanBank = String(nama_bank || '').trim();
    const cleanNo = String(nomor_rekening || '').trim();
    const initialBal = Number(saldo_awal || 0);
    if (!cleanBank || !cleanNo || !Number.isFinite(initialBal) || initialBal < 0) {
      res.status(400).json({ error: 'Data rekening tidak lengkap atau saldo awal negatif.' });
      return;
    }
    const db = loadDatabase();
    const rek = {
      id: `rek-${crypto.randomUUID().slice(0, 8)}`,
      nama_bank: cleanBank,
      nomor_rekening: cleanNo,
      saldo_awal: initialBal,
      saldo_berjalan: initialBal,
      created_at: new Date().toISOString(),
    };
    db.rekening.push(rek);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Arus Kas', rek.id, `Tambah rekening ${rek.nama_bank} (${rek.nomor_rekening})`);
    saveDatabase(db);
    res.status(201).json(rek);
  });

  app.post('/api/arus-kas', requireModuleAccess('arus_kas', ['direktur_utama', 'direktur_keuangan']), (req: AuthedRequest, res) => {
    const { tanggal, rekening_id, tipe, kategori, nominal, keterangan } = req.body as {
      tanggal?: string;
      rekening_id?: string;
      tipe?: 'MASUK' | 'KELUAR';
      kategori?: string;
      nominal?: number;
      keterangan?: string;
    };
    if (!rekening_id || (tipe !== 'MASUK' && tipe !== 'KELUAR') || !kategori || !Number(nominal)) {
      res.status(400).json({ error: 'Input arus kas tidak lengkap.' });
      return;
    }
    const db = loadDatabase();
    try {
      const trx = recordCashFlow(db, {
        tanggal: tanggal || new Date().toISOString().slice(0, 10),
        rekening_id,
        tipe,
        kategori: String(kategori).trim(),
        nominal: Number(nominal),
        keterangan: String(keterangan || '').trim(),
        referensi_modul: 'Manual',
        user: req.currentUser!,
      });
      appendAuditLog(
        db,
        req.currentUser!,
        'CREATE',
        'Arus Kas',
        trx.id,
        `Catat kas ${trx.tipe} ${trx.kategori} sebesar Rp ${trx.nominal.toLocaleString('id-ID')}`
      );
      saveDatabase(db);
      res.status(201).json(trx);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- MODUL 3: PENGELUARAN & APPROVAL WORKFLOW ---
  app.post('/api/kategori-pengeluaran', requireAuth(['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { nama, deskripsi } = req.body as { nama?: string; deskripsi?: string };
    const cleanNama = String(nama || '').trim();
    if (!cleanNama) {
      res.status(400).json({ error: 'Nama kategori wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    if (db.kategori_pengeluaran.some((k) => k.nama.toLowerCase() === cleanNama.toLowerCase())) {
      res.status(409).json({ error: 'Kategori sudah ada.' });
      return;
    }
    const kat = {
      id: `kat-${crypto.randomUUID().slice(0, 6)}`,
      nama: cleanNama,
      deskripsi: String(deskripsi || '').trim(),
      is_default: false,
    };
    db.kategori_pengeluaran.push(kat);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Kategori Pengeluaran', kat.id, `Tambah kategori pengeluaran "${kat.nama}"`);
    saveDatabase(db);
    res.status(201).json(kat);
  });

  app.post('/api/pengeluaran', requireModuleAccess('pengeluaran', ['direktur_utama', 'direktur_keuangan', 'staf_teknik', 'mandor']), (req: AuthedRequest, res) => {
    const { tanggal, kategori, uraian, lokasi_proyek, nominal, foto_nota_url } = req.body as {
      tanggal?: string;
      kategori?: string;
      uraian?: string;
      lokasi_proyek?: string;
      nominal?: number;
      foto_nota_url?: string;
    };
    if (!kategori || !uraian || !lokasi_proyek || !Number(nominal) || Number(nominal) <= 0) {
      res.status(400).json({ error: 'Kategori, uraian, lokasi proyek, dan nominal wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    const exp = {
      id: `exp-${crypto.randomUUID().slice(0, 8)}`,
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      kategori: String(kategori).trim(),
      uraian: String(uraian).trim(),
      lokasi_proyek: String(lokasi_proyek).trim(),
      nominal: Number(nominal),
      status: 'Diajukan' as const,
      foto_nota_url: foto_nota_url ? String(foto_nota_url) : undefined,
      created_by: req.currentUser!.id,
      created_by_name: req.currentUser!.nama_lengkap,
      created_at: new Date().toISOString(),
    };
    db.pengeluaran.unshift(exp);
    appendAuditLog(
      db,
      req.currentUser!,
      'CREATE',
      'Pengeluaran',
      exp.id,
      `Ajukan pengeluaran ${exp.kategori}: ${exp.uraian} (Rp ${exp.nominal.toLocaleString('id-ID')})`
    );
    saveDatabase(db);
    res.status(201).json(exp);
  });

  app.patch('/api/pengeluaran/:id/workflow', requireAuth(['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { action, catatan_approval, rekening_id, auto_pay } = req.body as {
      action?: 'APPROVE' | 'REJECT' | 'PAY' | 'HOLD';
      catatan_approval?: string;
      rekening_id?: string;
      auto_pay?: boolean;
    };
    const db = loadDatabase();
    const exp = db.pengeluaran.find((e) => e.id === req.params.id);
    if (!exp) {
      res.status(404).json({ error: 'Data pengeluaran tidak ditemukan.' });
      return;
    }

    const now = new Date().toISOString();

    if (action === 'APPROVE') {
      if (exp.status !== 'Diajukan') {
        res.status(400).json({ error: 'Hanya pengajuan berstatus Diajukan yang dapat disetujui.' });
        return;
      }
      exp.status = 'Disetujui';
      exp.catatan_approval = String(catatan_approval || '').trim() || 'Disetujui';
      exp.approved_by = req.currentUser!.id;
      exp.approved_by_name = req.currentUser!.nama_lengkap;
      exp.approved_at = now;

      let chosenRekId = rekening_id;
      if (!chosenRekId && auto_pay && exp.nominal > 0) {
        const sortedRek = [...db.rekening].sort(
          (a, b) => Number(b.saldo_berjalan || 0) - Number(a.saldo_berjalan || 0)
        );
        const sufficient = sortedRek.find((r) => Number(r.saldo_berjalan || 0) >= exp.nominal);
        if (sufficient) chosenRekId = sufficient.id;
      }

      if (chosenRekId) {
        try {
          recordCashFlow(db, {
            tanggal: now.slice(0, 10),
            rekening_id: chosenRekId,
            tipe: 'KELUAR',
            kategori: exp.kategori,
            nominal: exp.nominal,
            keterangan: `${exp.uraian} (${exp.lokasi_proyek})`,
            referensi_modul: 'Pengeluaran',
            referensi_id: exp.id,
            user: req.currentUser!,
          });
          exp.status = 'Dibayar';
          exp.rekening_id = chosenRekId;
          exp.paid_at = now;
        } catch (err) {
          if (rekening_id) {
            res.status(400).json({ error: (err as Error).message });
            return;
          }
        }
      }

      appendAuditLog(
        db,
        req.currentUser!,
        exp.status === 'Dibayar' ? 'PAY' : 'APPROVE',
        'Pengeluaran',
        exp.id,
        `${exp.status === 'Dibayar' ? 'Setujui & Bayar Otomatis' : 'Setujui'} pengeluaran ${exp.uraian} (Rp ${exp.nominal.toLocaleString('id-ID')})`
      );
      saveDatabase(db);
      res.json(exp);
      return;
    }

    if (action === 'REJECT') {
      if (exp.status !== 'Diajukan') {
        res.status(400).json({ error: 'Hanya pengajuan berstatus Diajukan yang dapat ditolak.' });
        return;
      }
      const reason =
        catatan_approval && catatan_approval.trim()
          ? catatan_approval.trim()
          : 'Ditolak oleh Direktur Utama';
      exp.status = 'Ditolak';
      exp.catatan_approval = reason;
      exp.approved_by = req.currentUser!.id;
      exp.approved_by_name = req.currentUser!.nama_lengkap;
      exp.approved_at = now;
      appendAuditLog(
        db,
        req.currentUser!,
        'REJECT',
        'Pengeluaran',
        exp.id,
        `Tolak pengeluaran ${exp.uraian} — Alasan: ${reason}`
      );
      saveDatabase(db);
      res.json(exp);
      return;
    }

    if (action === 'HOLD') {
      const note =
        catatan_approval && catatan_approval.trim()
          ? catatan_approval.trim()
          : 'Ditunda / perlu revisi oleh Direktur Utama';
      exp.status = 'Diajukan';
      exp.catatan_approval = note;
      exp.approved_by = req.currentUser!.id;
      exp.approved_by_name = req.currentUser!.nama_lengkap;
      exp.approved_at = now;
      appendAuditLog(
        db,
        req.currentUser!,
        'UPDATE',
        'Pengeluaran',
        exp.id,
        `Tunda / Revisi pengeluaran ${exp.uraian} — ${note}`
      );
      saveDatabase(db);
      res.json(exp);
      return;
    }

    if (action === 'PAY') {
      if (exp.status !== 'Disetujui' && exp.status !== 'Diajukan') {
        res.status(400).json({ error: 'Pengajuan sudah dibayar atau ditolak.' });
        return;
      }
      if (!rekening_id) {
        res.status(400).json({ error: 'Pilih rekening sumber dana untuk pembayaran.' });
        return;
      }
      try {
        recordCashFlow(db, {
          tanggal: now.slice(0, 10),
          rekening_id,
          tipe: 'KELUAR',
          kategori: exp.kategori,
          nominal: exp.nominal,
          keterangan: `${exp.uraian} (${exp.lokasi_proyek})`,
          referensi_modul: 'Pengeluaran',
          referensi_id: exp.id,
          user: req.currentUser!,
        });
        exp.status = 'Dibayar';
        exp.rekening_id = rekening_id;
        exp.paid_at = now;
        if (!exp.approved_by) {
          exp.approved_by = req.currentUser!.id;
          exp.approved_by_name = req.currentUser!.nama_lengkap;
          exp.approved_at = now;
        }
        if (catatan_approval) exp.catatan_approval = catatan_approval.trim();
        appendAuditLog(
          db,
          req.currentUser!,
          'PAY',
          'Pengeluaran',
          exp.id,
          `Bayar pengeluaran ${exp.uraian} Rp ${exp.nominal.toLocaleString('id-ID')}`
        );
        saveDatabase(db);
        res.json(exp);
        return;
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    res.status(400).json({ error: 'Aksi workflow tidak dikenali.' });
  });

  // --- MODUL 4: UANG MAKAN & BBM KARYAWAN ---
  app.post('/api/makan-bbm', requireAuth(), (req: AuthedRequest, res) => {
    const { tanggal, karyawan_id, jenis, nominal, lokasi_proyek, keterangan, foto_nota_url, rekening_id } = req.body as {
      tanggal?: string;
      karyawan_id?: string;
      jenis?: 'Uang Makan' | 'BBM' | 'Uang Makan & BBM';
      nominal?: number;
      lokasi_proyek?: string;
      keterangan?: string;
      foto_nota_url?: string;
      rekening_id?: string;
    };
    const db = loadDatabase();
    const role = req.currentUser!.role;
    const isFieldSelfOnly = role === 'karyawan_lapangan' || role === 'laden';
    const ownKaryawan =
      db.karyawan.find((k) => k.id === req.currentUser!.karyawan_id) ||
      db.karyawan.find(
        (k) => k.nama.trim().toLowerCase() === req.currentUser!.nama_lengkap.trim().toLowerCase()
      );
    const kar = isFieldSelfOnly
      ? ownKaryawan || db.karyawan.find((k) => k.id === karyawan_id)
      : db.karyawan.find((k) => k.id === karyawan_id) || ownKaryawan;
    if (isFieldSelfOnly && ownKaryawan && karyawan_id && karyawan_id !== ownKaryawan.id) {
      res.status(403).json({ error: 'Anda hanya dapat mengajukan klaim Makan & BBM untuk akun sendiri.' });
      return;
    }
    if (!kar || !jenis || !Number(nominal) || Number(nominal) <= 0 || !lokasi_proyek) {
      res.status(400).json({ error: 'Karyawan, jenis, lokasi proyek, dan nominal wajib diisi.' });
      return;
    }
    const cleanDate = tanggal || new Date().toISOString().slice(0, 10);
    const id = `mb-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    let statusBayar: 'Dicatat' | 'Dibayar' = 'Dicatat';
    const canAutoPay = !isFieldSelfOnly && Boolean(rekening_id);

    if (canAutoPay && rekening_id) {
      try {
        recordCashFlow(db, {
          tanggal: cleanDate,
          rekening_id,
          tipe: 'KELUAR',
          kategori: 'Makan & BBM',
          nominal: Number(nominal),
          keterangan: `${jenis} - ${kar.nama} (${lokasi_proyek})`,
          referensi_modul: 'Makan & BBM',
          referensi_id: id,
          user: req.currentUser!,
        });
        db.pengeluaran.unshift({
          id: `exp-${crypto.randomUUID().slice(0, 8)}`,
          tanggal: cleanDate,
          kategori: 'Makan & BBM',
          uraian: `${jenis} - ${kar.nama}`,
          lokasi_proyek: String(lokasi_proyek).trim(),
          nominal: Number(nominal),
          status: 'Dibayar',
          rekening_id,
          catatan_approval: `Auto-sinkron klaim ${jenis} (${kar.nama})`,
          created_by: req.currentUser!.id,
          created_by_name: req.currentUser!.nama_lengkap,
          approved_by: req.currentUser!.id,
          approved_by_name: req.currentUser!.nama_lengkap,
          approved_at: nowIso,
          paid_at: nowIso,
          created_at: nowIso,
        });
        statusBayar = 'Dibayar';
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    const item = {
      id,
      tanggal: cleanDate,
      karyawan_id: kar.id,
      nama_karyawan: kar.nama,
      jenis,
      nominal: Number(nominal),
      lokasi_proyek: String(lokasi_proyek).trim(),
      keterangan: String(keterangan || '').trim(),
      foto_nota_url: foto_nota_url ? String(foto_nota_url) : undefined,
      rekening_id: canAutoPay ? rekening_id || undefined : undefined,
      status_bayar: statusBayar,
      created_by: req.currentUser!.id,
      created_by_name: req.currentUser!.nama_lengkap,
      created_at: nowIso,
    };
    db.makan_bbm.unshift(item);
    appendAuditLog(
      db,
      req.currentUser!,
      'CREATE',
      'Makan & BBM',
      item.id,
      `Input ${item.jenis} untuk ${kar.nama} sebesar Rp ${item.nominal.toLocaleString('id-ID')}`
    );
    saveDatabase(db);
    res.status(201).json(item);
  });

  app.patch('/api/makan-bbm/:id/pay', requireModuleAccess('payroll', ['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { rekening_id } = req.body as { rekening_id?: string };
    if (!rekening_id) {
      res.status(400).json({ error: 'Pilih rekening sumber dana terlebih dahulu.' });
      return;
    }
    const db = loadDatabase();
    const mb = db.makan_bbm.find((m) => m.id === req.params.id);
    if (!mb) {
      res.status(404).json({ error: 'Data klaim Makan & BBM tidak ditemukan.' });
      return;
    }
    if (mb.status_bayar === 'Dibayar') {
      res.status(400).json({ error: 'Klaim ini sudah dibayarkan.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    try {
      recordCashFlow(db, {
        tanggal: todayStr,
        rekening_id,
        tipe: 'KELUAR',
        kategori: 'Makan & BBM',
        nominal: mb.nominal,
        keterangan: `${mb.jenis} - ${mb.nama_karyawan} (${mb.lokasi_proyek})`,
        referensi_modul: 'Makan & BBM',
        referensi_id: mb.id,
        user: req.currentUser!,
      });
      db.pengeluaran.unshift({
        id: `exp-${crypto.randomUUID().slice(0, 8)}`,
        tanggal: todayStr,
        kategori: 'Makan & BBM',
        uraian: `${mb.jenis} - ${mb.nama_karyawan}`,
        lokasi_proyek: mb.lokasi_proyek,
        nominal: mb.nominal,
        status: 'Dibayar',
        rekening_id,
        catatan_approval: `Auto-sinkron pembayaran ${mb.jenis} (${mb.nama_karyawan})`,
        created_by: req.currentUser!.id,
        created_by_name: req.currentUser!.nama_lengkap,
        approved_by: req.currentUser!.id,
        approved_by_name: req.currentUser!.nama_lengkap,
        approved_at: nowIso,
        paid_at: nowIso,
        created_at: nowIso,
      });
      mb.status_bayar = 'Dibayar';
      mb.rekening_id = rekening_id;
      appendAuditLog(db, req.currentUser!, 'PAY', 'Makan & BBM', mb.id, `Bayar klaim ${mb.jenis} ${mb.nama_karyawan} Rp ${mb.nominal.toLocaleString('id-ID')}`);
      saveDatabase(db);
      res.json(mb);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- MODUL 5: MATERIAL (MASTER, PEMBELIAN, PEMAKAIAN, PENJUALAN SISA) ---
  app.post('/api/material', requireAuth(['direktur_utama', 'direktur_keuangan', 'kepala_gudang', 'staf_gudang', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { kode_material, nama_material, satuan, stok_saat_ini, stok_minimum, harga_satuan_terakhir, lokasi_gudang, foto_url } = req.body as {
      kode_material?: string;
      nama_material?: string;
      satuan?: string;
      stok_saat_ini?: number;
      stok_minimum?: number;
      harga_satuan_terakhir?: number;
      lokasi_gudang?: string;
      foto_url?: string;
    };
    if (!kode_material || !nama_material || !satuan) {
      res.status(400).json({ error: 'Kode, nama material, dan satuan wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    const mat = {
      id: `mat-${crypto.randomUUID().slice(0, 8)}`,
      kode_material: String(kode_material).trim().toUpperCase(),
      nama_material: String(nama_material).trim(),
      satuan: String(satuan).trim(),
      stok_saat_ini: Math.max(0, Number(stok_saat_ini || 0)),
      stok_minimum: Math.max(0, Number(stok_minimum || 0)),
      harga_satuan_terakhir: Math.max(0, Number(harga_satuan_terakhir || 0)),
      lokasi_gudang: String(lokasi_gudang || 'Gudang Utama PT SMSI').trim(),
      foto_url: foto_url ? String(foto_url).trim() : undefined,
      updated_at: new Date().toISOString(),
    };
    db.material.push(mat);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Master Material', mat.id, `Tambah material ${mat.kode_material} - ${mat.nama_material}`);
    saveDatabase(db);
    res.status(201).json(mat);
  });

  app.post('/api/material/transaksi', requireModuleAccess('material', ['direktur_utama', 'direktur_keuangan', 'kepala_gudang', 'staf_gudang', 'staf_teknik', 'mandor']), (req: AuthedRequest, res) => {
    const { tanggal, material_id, tipe, qty, harga_satuan, proyek_jaringan, pembeli_supplier, rekening_id, keterangan } = req.body as {
      tanggal?: string;
      material_id?: string;
      tipe?: 'PEMBELIAN' | 'PEMAKAIAN' | 'PENJUALAN_SISA';
      qty?: number;
      harga_satuan?: number;
      proyek_jaringan?: string;
      pembeli_supplier?: string;
      rekening_id?: string;
      keterangan?: string;
    };

    if ((req.currentUser!.role === 'staf_teknik' || req.currentUser!.role === 'mandor') && tipe !== 'PEMAKAIAN') {
      res.status(403).json({ error: 'Staf Teknik / Mandor hanya dapat mencatat pemakaian material proyek.' });
      return;
    }

    const db = loadDatabase();
    const mat = db.material.find((m) => m.id === material_id);
    const numQty = Number(qty || 0);
    if (!mat || !tipe || numQty <= 0) {
      res.status(400).json({ error: 'Material, jenis transaksi, dan jumlah qty valid wajib diisi.' });
      return;
    }

    const unitPrice = Number(harga_satuan ?? mat.harga_satuan_terakhir);
    const totalNilai = numQty * unitPrice;
    const cleanDate = tanggal || new Date().toISOString().slice(0, 10);
    const trxId = `mt-${crypto.randomUUID().slice(0, 8)}`;

    if (tipe === 'PEMBELIAN') {
      mat.stok_saat_ini += numQty;
      if (unitPrice > 0) mat.harga_satuan_terakhir = unitPrice;
      if (rekening_id && totalNilai > 0) {
        try {
          recordCashFlow(db, {
            tanggal: cleanDate,
            rekening_id,
            tipe: 'KELUAR',
            kategori: 'Material',
            nominal: totalNilai,
            keterangan: `Pembelian ${numQty} ${mat.satuan} ${mat.nama_material} (${pembeli_supplier || 'Supplier'})`,
            referensi_modul: 'Material',
            referensi_id: trxId,
            user: req.currentUser!,
          });
        } catch (err) {
          res.status(400).json({ error: (err as Error).message });
          return;
        }
      }
    } else if (tipe === 'PEMAKAIAN') {
      if (mat.stok_saat_ini < numQty) {
        res.status(400).json({ error: `Stok ${mat.nama_material} tidak mencukupi (tersedia ${mat.stok_saat_ini} ${mat.satuan}).` });
        return;
      }
      mat.stok_saat_ini -= numQty;
    } else if (tipe === 'PENJUALAN_SISA') {
      if (mat.stok_saat_ini < numQty) {
        res.status(400).json({ error: `Stok ${mat.nama_material} tidak mencukupi untuk penjualan sisa.` });
        return;
      }
      mat.stok_saat_ini -= numQty;
      if (rekening_id && totalNilai > 0) {
        try {
          recordCashFlow(db, {
            tanggal: cleanDate,
            rekening_id,
            tipe: 'MASUK',
            kategori: 'Penjualan Material Sisa',
            nominal: totalNilai,
            keterangan: `Penjualan sisa ${numQty} ${mat.satuan} ${mat.nama_material} ke ${pembeli_supplier || 'Pembeli'}`,
            referensi_modul: 'Material',
            referensi_id: trxId,
            user: req.currentUser!,
          });
        } catch (err) {
          res.status(400).json({ error: (err as Error).message });
          return;
        }
      }
    }

    mat.updated_at = new Date().toISOString();
    const trx = {
      id: trxId,
      tanggal: cleanDate,
      material_id: mat.id,
      nama_material: mat.nama_material,
      satuan: mat.satuan,
      tipe,
      qty: numQty,
      harga_satuan: unitPrice,
      total_nilai: totalNilai,
      proyek_jaringan: String(proyek_jaringan || '').trim(),
      pembeli_supplier: String(pembeli_supplier || '').trim(),
      rekening_id: rekening_id || undefined,
      keterangan: String(keterangan || '').trim(),
      created_by: req.currentUser!.id,
      created_by_name: req.currentUser!.nama_lengkap,
      created_at: new Date().toISOString(),
    };
    db.material_transaksi.unshift(trx);
    appendAuditLog(
      db,
      req.currentUser!,
      'CREATE',
      'Material',
      trx.id,
      `${tipe} ${numQty} ${mat.satuan} ${mat.nama_material} (${proyek_jaringan || pembeli_supplier || '-'})`
    );
    saveDatabase(db);
    res.status(201).json({ trx, material: mat });
  });

  // --- MODUL 6: PERAWATAN ARMADA & ALAT KERJA ---
  app.post('/api/armada', requireAuth(['admin_aplikasi', 'manager_teknik']), (req: AuthedRequest, res) => {
    const { kode_unit, nama_unit, jenis, plat_nomor, pemegang, kondisi, foto_url } = req.body as {
      kode_unit?: string;
      nama_unit?: string;
      jenis?: 'Kendaraan Operasional' | 'Alat Kerja Jaringan';
      plat_nomor?: string;
      pemegang?: string;
      kondisi?: 'Baik' | 'Perlu Servis' | 'Dalam Perbaikan';
      foto_url?: string;
    };
    if (!kode_unit || !nama_unit || !jenis) {
      res.status(400).json({ error: 'Kode unit, nama unit, dan jenis wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    const item = {
      id: `arm-${crypto.randomUUID().slice(0, 8)}`,
      kode_unit: String(kode_unit).trim().toUpperCase(),
      nama_unit: String(nama_unit).trim(),
      jenis,
      plat_nomor: String(plat_nomor || '-').trim(),
      pemegang: String(pemegang || '-').trim(),
      kondisi: kondisi || 'Baik',
      foto_url: foto_url ? String(foto_url).trim() : undefined,
      created_at: new Date().toISOString(),
    };
    db.armada.push(item);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Master Armada', item.id, `Tambah unit ${item.kode_unit} - ${item.nama_unit}`);
    saveDatabase(db);
    res.status(201).json(item);
  });

  app.post('/api/servis-armada', requireModuleAccess('driver_armada', ['direktur_utama', 'direktur_keuangan', 'manager_teknik', 'kepala_gudang', 'staf_gudang', 'driver', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { tanggal, armada_id, jenis_servis, bengkel_vendor, biaya, keterangan, foto_nota_url, rekening_id, kondisi_terbaru } = req.body as {
      tanggal?: string;
      armada_id?: string;
      jenis_servis?: string;
      bengkel_vendor?: string;
      biaya?: number;
      keterangan?: string;
      foto_nota_url?: string;
      rekening_id?: string;
      kondisi_terbaru?: 'Baik' | 'Perlu Servis' | 'Dalam Perbaikan';
    };
    const db = loadDatabase();
    const unit = db.armada.find((a) => a.id === armada_id);
    if (!unit || !jenis_servis || !bengkel_vendor || Number(biaya) < 0) {
      res.status(400).json({ error: 'Unit armada, jenis servis, bengkel, dan biaya wajib diisi.' });
      return;
    }
    const cleanDate = tanggal || new Date().toISOString().slice(0, 10);
    const srvId = `srv-${crypto.randomUUID().slice(0, 8)}`;
    const numBiaya = Number(biaya || 0);

    if (rekening_id && numBiaya > 0) {
      try {
        recordCashFlow(db, {
          tanggal: cleanDate,
          rekening_id,
          tipe: 'KELUAR',
          kategori: 'Armada',
          nominal: numBiaya,
          keterangan: `Servis ${unit.nama_unit}: ${jenis_servis} (${bengkel_vendor})`,
          referensi_modul: 'Armada',
          referensi_id: srvId,
          user: req.currentUser!,
        });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    if (kondisi_terbaru) {
      unit.kondisi = kondisi_terbaru;
    }

    const srv = {
      id: srvId,
      tanggal: cleanDate,
      armada_id: unit.id,
      nama_unit: unit.nama_unit,
      jenis_servis: String(jenis_servis).trim(),
      bengkel_vendor: String(bengkel_vendor).trim(),
      biaya: numBiaya,
      keterangan: String(keterangan || '').trim(),
      foto_nota_url: foto_nota_url ? String(foto_nota_url) : undefined,
      rekening_id: rekening_id || undefined,
      created_by: req.currentUser!.id,
      created_by_name: req.currentUser!.nama_lengkap,
      created_at: new Date().toISOString(),
    };
    db.servis_armada.unshift(srv);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Perawatan Armada', srv.id, `Catat servis ${unit.nama_unit} Rp ${numBiaya.toLocaleString('id-ID')}`);
    saveDatabase(db);
    res.status(201).json(srv);
  });

  // --- MODUL 7: KARYAWAN & PAYROLL ---
  app.post('/api/karyawan', requireModuleAccess('payroll', ['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { nik, nama, jabatan, divisi, no_hp, gaji_pokok } = req.body as {
      nik?: string;
      nama?: string;
      jabatan?: string;
      divisi?: string;
      no_hp?: string;
      gaji_pokok?: number;
    };
    if (!nik || !nama || !jabatan || Number(gaji_pokok) < 0) {
      res.status(400).json({ error: 'NIK, nama, jabatan, dan gaji pokok wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    const kar = {
      id: `kar-${crypto.randomUUID().slice(0, 8)}`,
      nik: String(nik).trim().toUpperCase(),
      nama: String(nama).trim(),
      jabatan: String(jabatan).trim(),
      divisi: String(divisi || 'Operasional Jaringan').trim(),
      no_hp: String(no_hp || '').trim(),
      gaji_pokok: Number(gaji_pokok || 0),
      status_aktif: true,
      created_at: new Date().toISOString(),
    };
    db.karyawan.push(kar);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Master Karyawan', kar.id, `Tambah karyawan ${kar.nama} (${kar.jabatan})`);
    saveDatabase(db);
    res.status(201).json(kar);
  });

  app.post('/api/payroll', requireModuleAccess('payroll', ['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { bulan, tahun, karyawan_id, gaji_pokok, lembur, tunjangan, potongan } = req.body as {
      bulan?: number;
      tahun?: number;
      karyawan_id?: string;
      gaji_pokok?: number;
      lembur?: number;
      tunjangan?: number;
      potongan?: number;
    };
    const db = loadDatabase();
    const kar = db.karyawan.find((k) => k.id === karyawan_id);
    if (!kar || !bulan || !tahun) {
      res.status(400).json({ error: 'Karyawan dan periode bulan/tahun wajib diisi.' });
      return;
    }
    const gp = Number(gaji_pokok ?? kar.gaji_pokok);
    const lb = Number(lembur || 0);
    const tj = Number(tunjangan || 0);
    const pt = Number(potongan || 0);
    const total = Math.max(0, gp + lb + tj - pt);

    const item = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      bulan: Number(bulan),
      tahun: Number(tahun),
      karyawan_id: kar.id,
      nama_karyawan: kar.nama,
      jabatan: kar.jabatan,
      gaji_pokok: gp,
      lembur: lb,
      tunjangan: tj,
      potongan: pt,
      total_bersih: total,
      status: 'Draft' as const,
      created_by: req.currentUser!.id,
      created_at: new Date().toISOString(),
    };
    db.payroll.unshift(item);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Payroll', item.id, `Buat slip gaji ${kar.nama} (${bulan}/${tahun}) Rp ${total.toLocaleString('id-ID')}`);
    saveDatabase(db);
    res.status(201).json(item);
  });

  app.post('/api/payroll/generate-batch', requireModuleAccess('payroll', ['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { bulan, tahun } = req.body as { bulan?: number; tahun?: number };
    const m = Number(bulan);
    const y = Number(tahun);
    if (!m || !y) {
      res.status(400).json({ error: 'Bulan dan tahun wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    const created: typeof db.payroll = [];
    for (const kar of db.karyawan.filter((k) => k.status_aktif)) {
      const exists = db.payroll.some((p) => p.karyawan_id === kar.id && p.bulan === m && p.tahun === y);
      if (!exists) {
        const entry = {
          id: `pay-${crypto.randomUUID().slice(0, 8)}`,
          bulan: m,
          tahun: y,
          karyawan_id: kar.id,
          nama_karyawan: kar.nama,
          jabatan: kar.jabatan,
          gaji_pokok: kar.gaji_pokok,
          lembur: 0,
          tunjangan: 500000,
          potongan: 0,
          total_bersih: kar.gaji_pokok + 500000,
          status: 'Draft' as const,
          created_by: req.currentUser!.id,
          created_at: new Date().toISOString(),
        };
        db.payroll.unshift(entry);
        created.push(entry);
      }
    }
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Payroll', `batch-${m}-${y}`, `Generate batch gaji periode ${m}/${y} (${created.length} karyawan)`);
    saveDatabase(db);
    res.status(201).json({ createdCount: created.length, items: created });
  });

  app.patch('/api/payroll/:id/workflow', requireModuleAccess('payroll', ['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { action, rekening_id } = req.body as { action?: 'APPROVE' | 'PAY'; rekening_id?: string };
    const db = loadDatabase();
    const pay = db.payroll.find((p) => p.id === req.params.id);
    if (!pay) {
      res.status(404).json({ error: 'Data payroll tidak ditemukan.' });
      return;
    }

    if (action === 'APPROVE') {
      if (req.currentUser!.role === 'direktur_utama' || req.currentUser!.role === 'direktur_keuangan' || req.currentUser!.role === 'admin_kantor') {
        pay.status = 'Disetujui';
        appendAuditLog(db, req.currentUser!, 'APPROVE', 'Payroll', pay.id, `Setujui gaji ${pay.nama_karyawan} (${pay.bulan}/${pay.tahun})`);
        saveDatabase(db);
        res.json(pay);
        return;
      }
      res.status(403).json({ error: 'Persetujuan payroll dilakukan oleh Direktur Utama, Direktur Keuangan, atau Admin Kantor.' });
      return;
    }

    if (action === 'PAY') {
      if (req.currentUser!.role !== 'direktur_utama' && req.currentUser!.role !== 'direktur_keuangan' && req.currentUser!.role !== 'admin_kantor') {
        res.status(403).json({ error: 'Pembayaran gaji ke rekening hanya dilakukan oleh Direktur Utama, Direktur Keuangan, atau Admin Kantor.' });
        return;
      }
      if (pay.status === 'Dibayar') {
        res.status(400).json({ error: 'Gaji ini sudah dibayarkan.' });
        return;
      }
      if (!rekening_id) {
        res.status(400).json({ error: 'Pilih rekening sumber dana pembayaran gaji.' });
        return;
      }
      const now = new Date().toISOString();
      const todayStr = now.slice(0, 10);
      try {
        recordCashFlow(db, {
          tanggal: todayStr,
          rekening_id,
          tipe: 'KELUAR',
          kategori: 'Gaji',
          nominal: pay.total_bersih,
          keterangan: `Pembayaran Gaji ${pay.nama_karyawan} (${pay.bulan}/${pay.tahun})`,
          referensi_modul: 'Payroll',
          referensi_id: pay.id,
          user: req.currentUser!,
        });
        db.pengeluaran.unshift({
          id: `exp-${crypto.randomUUID().slice(0, 8)}`,
          tanggal: todayStr,
          kategori: 'Gaji & Payroll',
          uraian: `Pembayaran Gaji ${pay.nama_karyawan} (${pay.bulan}/${pay.tahun})`,
          lokasi_proyek: 'Kantor & Lapangan PT SMSI',
          nominal: pay.total_bersih,
          status: 'Dibayar',
          rekening_id,
          catatan_approval: `Auto-sinkron pembayaran gaji (${pay.nama_karyawan})`,
          created_by: req.currentUser!.id,
          created_by_name: req.currentUser!.nama_lengkap,
          approved_by: req.currentUser!.id,
          approved_by_name: req.currentUser!.nama_lengkap,
          approved_at: now,
          paid_at: now,
          created_at: now,
        });
        pay.status = 'Dibayar';
        pay.rekening_id = rekening_id;
        pay.dibayar_at = now;
        appendAuditLog(db, req.currentUser!, 'PAY', 'Payroll', pay.id, `Bayar gaji ${pay.nama_karyawan} Rp ${pay.total_bersih.toLocaleString('id-ID')}`);
        saveDatabase(db);
        res.json(pay);
        return;
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    res.status(400).json({ error: 'Aksi payroll tidak valid.' });
  });

  app.post('/api/payroll/bayar-semua', requireModuleAccess('payroll', ['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { bulan, tahun, rekening_id } = req.body as { bulan?: number; tahun?: number; rekening_id?: string };
    const m = Number(bulan);
    const y = Number(tahun);
    if (!m || !y || !rekening_id) {
      res.status(400).json({ error: 'Periode bulan/tahun dan rekening sumber dana wajib dipilih.' });
      return;
    }
    const db = loadDatabase();
    const monthPrefix = `${y}-${String(m).padStart(2, '0')}`;
    const unpaidPayrolls = db.payroll.filter((p) => p.bulan === m && p.tahun === y && p.status !== 'Dibayar');
    const unpaidMakans = db.makan_bbm.filter((mb) => mb.tanggal.startsWith(monthPrefix) && mb.status_bayar !== 'Dibayar');

    const totalNeeded =
      unpaidPayrolls.reduce((s, p) => s + p.total_bersih, 0) +
      unpaidMakans.reduce((s, mb) => s + mb.nominal, 0);

    if (totalNeeded <= 0) {
      res.json({ paidPayrollCount: 0, paidMakanCount: 0, totalNominal: 0 });
      return;
    }

    const rek = db.rekening.find((r) => r.id === rekening_id);
    if (!rek) {
      res.status(404).json({ error: 'Rekening tidak ditemukan.' });
      return;
    }
    if (rek.saldo_berjalan < totalNeeded) {
      res.status(400).json({ error: `Saldo ${rek.nama_bank} (Rp ${rek.saldo_berjalan.toLocaleString('id-ID')}) tidak mencukupi untuk total bayar Rp ${totalNeeded.toLocaleString('id-ID')}.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    for (const p of unpaidPayrolls) {
      if (p.total_bersih > 0) {
        recordCashFlow(db, {
          tanggal: todayStr,
          rekening_id,
          tipe: 'KELUAR',
          kategori: 'Gaji',
          nominal: p.total_bersih,
          keterangan: `Pembayaran Gaji ${p.nama_karyawan} (${m}/${y})`,
          referensi_modul: 'Payroll',
          referensi_id: p.id,
          user: req.currentUser!,
        });
        db.pengeluaran.unshift({
          id: `exp-${crypto.randomUUID().slice(0, 8)}`,
          tanggal: todayStr,
          kategori: 'Gaji & Payroll',
          uraian: `Pembayaran Gaji ${p.nama_karyawan} (${m}/${y})`,
          lokasi_proyek: 'Kantor & Lapangan PT SMSI',
          nominal: p.total_bersih,
          status: 'Dibayar',
          rekening_id,
          catatan_approval: `Auto-sinkron Bayar Semua (${p.nama_karyawan})`,
          created_by: req.currentUser!.id,
          created_by_name: req.currentUser!.nama_lengkap,
          approved_by: req.currentUser!.id,
          approved_by_name: req.currentUser!.nama_lengkap,
          approved_at: nowIso,
          paid_at: nowIso,
          created_at: nowIso,
        });
      }
      p.status = 'Dibayar';
      p.rekening_id = rekening_id;
      p.dibayar_at = nowIso;
    }

    for (const mb of unpaidMakans) {
      if (mb.nominal > 0) {
        recordCashFlow(db, {
          tanggal: todayStr,
          rekening_id,
          tipe: 'KELUAR',
          kategori: 'Makan & BBM',
          nominal: mb.nominal,
          keterangan: `${mb.jenis} - ${mb.nama_karyawan} (${mb.lokasi_proyek})`,
          referensi_modul: 'Makan & BBM',
          referensi_id: mb.id,
          user: req.currentUser!,
        });
        db.pengeluaran.unshift({
          id: `exp-${crypto.randomUUID().slice(0, 8)}`,
          tanggal: todayStr,
          kategori: 'Makan & BBM',
          uraian: `${mb.jenis} - ${mb.nama_karyawan}`,
          lokasi_proyek: mb.lokasi_proyek,
          nominal: mb.nominal,
          status: 'Dibayar',
          rekening_id,
          catatan_approval: `Auto-sinkron Bayar Semua (${mb.nama_karyawan})`,
          created_by: req.currentUser!.id,
          created_by_name: req.currentUser!.nama_lengkap,
          approved_by: req.currentUser!.id,
          approved_by_name: req.currentUser!.nama_lengkap,
          approved_at: nowIso,
          paid_at: nowIso,
          created_at: nowIso,
        });
      }
      mb.status_bayar = 'Dibayar';
      mb.rekening_id = rekening_id;
    }

    appendAuditLog(db, req.currentUser!, 'PAY', 'Payroll', `batch-pay-${m}-${y}`, `Bayar Semua SDM (${m}/${y}): ${unpaidPayrolls.length} gaji + ${unpaidMakans.length} makan/BBM`);
    saveDatabase(db);
    res.json({ paidPayrollCount: unpaidPayrolls.length, paidMakanCount: unpaidMakans.length, totalNominal: totalNeeded });
  });

  // --- MODUL 8: PIUTANG & PENGINGAT JATUH TEMPO ---
  app.post('/api/piutang', requireModuleAccess('piutang', ['direktur_utama', 'direktur_keuangan']), (req: AuthedRequest, res) => {
    const { tanggal, nama_pihak, nomor_invoice, proyek, total_piutang, jatuh_tempo, keterangan } = req.body as {
      tanggal?: string;
      nama_pihak?: string;
      nomor_invoice?: string;
      proyek?: string;
      total_piutang?: number;
      jatuh_tempo?: string;
      keterangan?: string;
    };
    if (!nama_pihak || !nomor_invoice || !proyek || !Number(total_piutang) || !jatuh_tempo) {
      res.status(400).json({ error: 'Pihak penagihan, nomor invoice, proyek, nominal, dan tanggal jatuh tempo wajib diisi.' });
      return;
    }
    const total = Number(total_piutang);
    const db = loadDatabase();
    const item = {
      id: `piu-${crypto.randomUUID().slice(0, 8)}`,
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      nama_pihak: String(nama_pihak).trim(),
      nomor_invoice: String(nomor_invoice).trim(),
      proyek: String(proyek).trim(),
      total_piutang: total,
      terbayar: 0,
      sisa_piutang: total,
      jatuh_tempo,
      status: 'Belum Lunas' as const,
      keterangan: String(keterangan || '').trim(),
      created_by: req.currentUser!.id,
      created_at: new Date().toISOString(),
    };
    db.piutang.unshift(item);
    appendAuditLog(db, req.currentUser!, 'CREATE', 'Piutang', item.id, `Catat piutang ${item.nomor_invoice} (${item.nama_pihak}) Rp ${total.toLocaleString('id-ID')}`);
    saveDatabase(db);
    res.status(201).json(item);
  });

  app.post('/api/piutang/:id/bayar', requireModuleAccess('piutang', ['direktur_utama', 'direktur_keuangan']), (req: AuthedRequest, res) => {
    const { nominal_bayar, rekening_id, tanggal, keterangan } = req.body as {
      nominal_bayar?: number;
      rekening_id?: string;
      tanggal?: string;
      keterangan?: string;
    };
    const db = loadDatabase();
    const piu = db.piutang.find((p) => p.id === req.params.id);
    if (!piu) {
      res.status(404).json({ error: 'Data piutang tidak ditemukan.' });
      return;
    }
    const bayar = Number(nominal_bayar || 0);
    if (bayar <= 0 || bayar > piu.sisa_piutang || !rekening_id) {
      res.status(400).json({ error: 'Nominal bayar tidak valid atau melebihi sisa piutang, dan rekening wajib dipilih.' });
      return;
    }
    const cleanDate = tanggal || new Date().toISOString().slice(0, 10);
    try {
      recordCashFlow(db, {
        tanggal: cleanDate,
        rekening_id,
        tipe: 'MASUK',
        kategori: 'Pelunasan Piutang',
        nominal: bayar,
        keterangan: `Pembayaran ${piu.nomor_invoice} - ${piu.nama_pihak}${keterangan ? ` (${keterangan})` : ''}`,
        referensi_modul: 'Piutang',
        referensi_id: piu.id,
        user: req.currentUser!,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    piu.terbayar += bayar;
    piu.sisa_piutang = Math.max(0, piu.total_piutang - piu.terbayar);
    piu.status = piu.sisa_piutang === 0 ? 'Lunas' : 'Lunas Sebagian';

    appendAuditLog(
      db,
      req.currentUser!,
      'PAY',
      'Piutang',
      piu.id,
      `Terima pembayaran piutang ${piu.nomor_invoice} sebesar Rp ${bayar.toLocaleString('id-ID')} (Status: ${piu.status})`
    );
    saveDatabase(db);
    res.json(piu);
  });

  // --- MODUL 9 & 10: PROFIL KARYAWAN, ABSENSI GPS GEOFENCING & KINERJA ---
  app.post('/api/profil/foto', requireAuth(), (req: AuthedRequest, res) => {
    const { foto_profil_url } = req.body as { foto_profil_url?: string };
    const cleanUrl = String(foto_profil_url || '').trim();
    if (!cleanUrl || !/^\/api\/uploads\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(cleanUrl)) {
      res.status(400).json({ error: 'URL foto profil tidak valid.' });
      return;
    }

    const db = loadDatabase();
    const user = db.users.find((u) => u.id === req.currentUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    user.foto_profil_url = cleanUrl;
    const karId = user.karyawan_id || (user.role === 'karyawan_lapangan' || user.role === 'laden' || user.role === 'driver' ? ensureLinkedKaryawan(db, user) : undefined);
    if (karId) {
      const kar = db.karyawan.find((k) => k.id === karId);
      if (kar) kar.foto_profil_url = cleanUrl;
    }
    appendAuditLog(
      db,
      req.currentUser!,
      'UPDATE',
      'Profil Karyawan',
      user.id,
      `Memperbarui foto profil ${user.nama_lengkap}`
    );
    saveDatabase(db);
    res.json({ user: toSafeUser(user) });
  });

  app.post('/api/absensi/check-in', requireAuth(), (req: AuthedRequest, res) => {
    const { latitude, longitude, mode_simulasi, lokasi, peran_hari_ini } = req.body as {
      latitude?: number | null;
      longitude?: number | null;
      mode_simulasi?: boolean;
      lokasi?: string;
      peran_hari_ini?: DailyFieldRole;
    };
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === req.currentUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const karId = ensureLinkedKaryawan(db, user);
    const kar = db.karyawan.find((k) => k.id === karId);
    const cfg = db.pengaturan_absensi;

    const useSim = Boolean(mode_simulasi);
    const hasCoords =
      useSim ||
      (latitude !== null &&
        latitude !== undefined &&
        longitude !== null &&
        longitude !== undefined &&
        Number.isFinite(Number(latitude)) &&
        Number.isFinite(Number(longitude)));
    const lat = hasCoords ? (useSim ? cfg.latitude : Number(latitude)) : undefined;
    const lng = hasCoords ? (useSim ? cfg.longitude : Number(longitude)) : undefined;
    const jarakMeter =
      hasCoords && lat !== undefined && lng !== undefined
        ? useSim
          ? 0
          : calculateHaversineDistanceMeters(lat, lng, cfg.latitude, cfg.longitude)
        : undefined;

    if (!useSim && jarakMeter !== undefined && jarakMeter > cfg.radius_meter) {
      res.status(400).json({
        error: `Di luar jangkauan geofencing! Jarak Anda ${jarakMeter} meter dari ${cfg.nama_lokasi} (maksimal ${cfg.radius_meter} meter).`,
        jarak_meter: jarakMeter,
      });
      return;
    }

    const customLokasi = typeof lokasi === 'string' ? lokasi.trim() : '';
    const lokasiMasuk = customLokasi
      ? customLokasi
      : useSim && lat !== undefined && lng !== undefined
        ? `${cfg.nama_lokasi} (Simulasi · 0 m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
        : lat !== undefined && lng !== undefined
          ? jarakMeter !== undefined && jarakMeter <= cfg.radius_meter
            ? `${cfg.nama_lokasi} (${jarakMeter} m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
            : `${lat.toFixed(6)}, ${lng.toFixed(6)}`
          : 'Lokasi tidak tersedia (GPS nonaktif)';

    const { tanggal, jam, totalMinutes } = getWibNow();
    const nowIso = new Date().toISOString();
    const existingToday = db.absensi.find(
      (a) => (a.karyawan_id === karId || a.user_id === user.id) && a.tanggal === tanggal
    );
    if (existingToday && existingToday.jam_masuk) {
      res.status(400).json({ error: `Anda sudah melakukan Absen Masuk hari ini.` });
      return;
    }

    const batasMinutes = parseTimeToMinutes(cfg.jam_masuk) + Number(cfg.toleransi_terlambat_menit || 0);
    const isOnTime = totalMinutes <= batasMinutes;
    const statusMasuk = isOnTime ? ('Tepat Waktu' as const) : ('Terlambat' as const);
    const statusSimple = isOnTime ? ('Hadir' as const) : ('Terlambat' as const);
    const selectedDailyRole = normalizeDailyFieldRole(peran_hari_ini);

    const record = {
      id: existingToday?.id || `abs-${crypto.randomUUID().slice(0, 8)}`,
      tanggal,
      karyawan_id: karId,
      user_id: user.id,
      nama_karyawan: kar?.nama || user.nama_lengkap,
      divisi: kar?.divisi || 'Operasional Jaringan',
      jam_masuk: nowIso,
      lat_masuk: lat,
      lng_masuk: lng,
      jarak_masuk_meter: jarakMeter,
      lokasi_masuk: lokasiMasuk,
      lokasi: lokasiMasuk,
      mode_simulasi: useSim,
      status: statusSimple,
      status_masuk: statusMasuk,
      peran_hari_ini: selectedDailyRole,
      created_at: existingToday?.created_at || nowIso,
    };
    if (existingToday) {
      Object.assign(existingToday, record);
    } else {
      db.absensi.unshift(record);
    }
    if (selectedDailyRole && db.rotasi_mandor) {
      user.peran_hari_ini = selectedDailyRole;
      if (!db.rotasi_mandor.penugasan_harian) db.rotasi_mandor.penugasan_harian = {};
      const key = (user.email || user.id).trim().toLowerCase();
      db.rotasi_mandor.penugasan_harian[key] = {
        key,
        email: user.email,
        profile_id: user.id,
        nama: user.nama_lengkap,
        peran_hari_ini: selectedDailyRole,
        tanggal,
        updated_at: nowIso,
        updated_by: `${user.nama_lengkap} (Absen Masuk)`,
        source: 'self_assign',
      };
      db.rotasi_mandor.anggota = (db.rotasi_mandor.anggota || []).map((a) =>
        a.email.trim().toLowerCase() === key
          ? {
              ...a,
              peran_hari_ini: selectedDailyRole,
              is_mandor_aktif: selectedDailyRole === 'mandor',
              tanggal_ditunjuk: selectedDailyRole === 'mandor' ? tanggal : a.tanggal_ditunjuk,
            }
          : a
      );
      db.rotasi_mandor.updated_at = nowIso;
    }
    appendAuditLog(
      db,
      user,
      existingToday ? 'UPDATE' : 'CREATE',
      'Absensi GPS',
      record.id,
      `Absen Masuk ${record.nama_karyawan} pukul ${jam} WIB (${statusSimple}${selectedDailyRole ? `, tugas: ${DAILY_FIELD_ROLE_LABELS[selectedDailyRole]}` : ''}${jarakMeter !== undefined ? `, jarak ${jarakMeter}m` : ' [Tanpa GPS]'}${useSim ? ' [Simulasi]' : ''})`
    );
    saveDatabase(db);
    res.status(201).json(record);
  });

  app.post('/api/absensi/check-out', requireAuth(), (req: AuthedRequest, res) => {
    const { latitude, longitude, mode_simulasi, lokasi } = req.body as {
      latitude?: number | null;
      longitude?: number | null;
      mode_simulasi?: boolean;
      lokasi?: string;
    };
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === req.currentUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const karId = ensureLinkedKaryawan(db, user);
    const cfg = db.pengaturan_absensi;
    const { tanggal, jam } = getWibNow();
    const nowIso = new Date().toISOString();

    const record = db.absensi.find(
      (a) => (a.karyawan_id === karId || a.user_id === user.id) && a.tanggal === tanggal
    );
    if (!record || !record.jam_masuk) {
      res.status(400).json({ error: 'Anda belum melakukan Absen Masuk hari ini.' });
      return;
    }
    if (record.jam_pulang) {
      res.status(400).json({ error: `Anda sudah melakukan Absen Pulang hari ini.` });
      return;
    }

    const useSim = Boolean(mode_simulasi);
    const hasCoords =
      useSim ||
      (latitude !== null &&
        latitude !== undefined &&
        longitude !== null &&
        longitude !== undefined &&
        Number.isFinite(Number(latitude)) &&
        Number.isFinite(Number(longitude)));
    const lat = hasCoords ? (useSim ? cfg.latitude : Number(latitude)) : undefined;
    const lng = hasCoords ? (useSim ? cfg.longitude : Number(longitude)) : undefined;
    const jarakMeter =
      hasCoords && lat !== undefined && lng !== undefined
        ? useSim
          ? 0
          : calculateHaversineDistanceMeters(lat, lng, cfg.latitude, cfg.longitude)
        : undefined;

    if (!useSim && jarakMeter !== undefined && jarakMeter > cfg.radius_meter) {
      res.status(400).json({
        error: `Di luar jangkauan geofencing! Jarak Anda ${jarakMeter} meter dari ${cfg.nama_lokasi} (maksimal ${cfg.radius_meter} meter).`,
        jarak_meter: jarakMeter,
      });
      return;
    }

    const customLokasi = typeof lokasi === 'string' ? lokasi.trim() : '';
    const lokasiPulang = customLokasi
      ? customLokasi
      : useSim && lat !== undefined && lng !== undefined
        ? `${cfg.nama_lokasi} (Simulasi · 0 m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
        : lat !== undefined && lng !== undefined
          ? jarakMeter !== undefined && jarakMeter <= cfg.radius_meter
            ? `${cfg.nama_lokasi} (${jarakMeter} m · ${lat.toFixed(5)}, ${lng.toFixed(5)})`
            : `${lat.toFixed(6)}, ${lng.toFixed(6)}`
          : 'Lokasi tidak tersedia (GPS nonaktif)';

    record.jam_pulang = nowIso;
    record.lat_pulang = lat;
    record.lng_pulang = lng;
    record.jarak_pulang_meter = jarakMeter;
    record.lokasi_pulang = lokasiPulang;
    appendAuditLog(
      db,
      user,
      'UPDATE',
      'Absensi GPS',
      record.id,
      `Absen Pulang ${record.nama_karyawan} pukul ${jam} WIB (${jarakMeter !== undefined ? `jarak ${jarakMeter}m` : 'Tanpa GPS'}${useSim ? ' [Simulasi]' : ''})`
    );
    saveDatabase(db);
    res.json(record);
  });

  app.put('/api/pengaturan-absensi', requireAuth(['admin_aplikasi']), (req: AuthedRequest, res) => {
    const {
      jam_masuk,
      toleransi_terlambat_menit,
      jam_pulang,
      nama_lokasi,
      latitude,
      longitude,
      radius_meter,
    } = req.body as {
      jam_masuk?: string;
      toleransi_terlambat_menit?: number;
      jam_pulang?: string;
      nama_lokasi?: string;
      latitude?: number;
      longitude?: number;
      radius_meter?: number;
    };

    if (!jam_masuk || !/^\d{2}:\d{2}$/.test(jam_masuk) || !jam_pulang || !/^\d{2}:\d{2}$/.test(jam_pulang)) {
      res.status(400).json({ error: 'Format Jam Masuk dan Jam Pulang harus JJ:MM (contoh 08:00).' });
      return;
    }
    const tol = Number(toleransi_terlambat_menit);
    const lat = Number(latitude);
    const lng = Number(longitude);
    const rad = Number(radius_meter);
    if (!Number.isFinite(tol) || tol < 0 || tol > 180) {
      res.status(400).json({ error: 'Toleransi keterlambatan harus antara 0 hingga 180 menit.' });
      return;
    }
    if (!nama_lokasi || !nama_lokasi.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(rad) || rad < 10) {
      res.status(400).json({ error: 'Nama lokasi, latitude, longitude, dan radius minimal 10 meter wajib valid.' });
      return;
    }

    const db = loadDatabase();
    db.pengaturan_absensi = {
      jam_masuk,
      toleransi_terlambat_menit: Math.round(tol),
      jam_pulang,
      nama_lokasi: nama_lokasi.trim(),
      latitude: lat,
      longitude: lng,
      radius_meter: Math.round(rad),
      updated_at: new Date().toISOString(),
      updated_by: req.currentUser!.nama_lengkap,
    };
    appendAuditLog(
      db,
      req.currentUser!,
      'UPDATE',
      'Pengaturan Absensi & Geofencing',
      'pengaturan-absensi',
      `Perbarui jam masuk ${jam_masuk} (toleransi ${Math.round(tol)}m), pulang ${jam_pulang}, radius ${Math.round(rad)}m di ${nama_lokasi.trim()}`
    );
    saveDatabase(db);
    res.json(db.pengaturan_absensi);
  });

  app.put('/api/kinerja-karyawan/:karyawanId', requireAuth(['admin_aplikasi', 'admin_kantor']), (req: AuthedRequest, res) => {
    const { skor_produktivitas, skor_k3_nota, catatan_penilai } = req.body as {
      skor_produktivitas?: number;
      skor_k3_nota?: number;
      catatan_penilai?: string;
    };
    const prod = Number(skor_produktivitas);
    const k3 = Number(skor_k3_nota);
    if (!Number.isFinite(prod) || prod < 0 || prod > 100 || !Number.isFinite(k3) || k3 < 0 || k3 > 100) {
      res.status(400).json({ error: 'Skor Produktivitas dan Kepatuhan K3 harus bernilai 0 sampai 100.' });
      return;
    }

    const db = loadDatabase();
    const kar = db.karyawan.find((k) => k.id === req.params.karyawanId);
    if (!kar) {
      res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
      return;
    }

    const now = new Date().toISOString();
    let existing = db.kinerja_karyawan.find((k) => k.karyawan_id === kar.id);
    if (!existing) {
      existing = {
        karyawan_id: kar.id,
        skor_produktivitas: prod,
        skor_k3_nota: k3,
        catatan_penilai: String(catatan_penilai || '').trim(),
        updated_at: now,
        updated_by: req.currentUser!.nama_lengkap,
      };
      db.kinerja_karyawan.push(existing);
    } else {
      existing.skor_produktivitas = prod;
      existing.skor_k3_nota = k3;
      existing.catatan_penilai = String(catatan_penilai || '').trim();
      existing.updated_at = now;
      existing.updated_by = req.currentUser!.nama_lengkap;
    }

    appendAuditLog(
      db,
      req.currentUser!,
      'UPDATE',
      'Kinerja Karyawan',
      kar.id,
      `Perbarui skor kinerja ${kar.nama} (Produktivitas: ${prod}%, K3 & Nota: ${k3}%)`
    );
    saveDatabase(db);
    res.json(existing);
  });

  app.post('/api/penugasan-harian', requireAuth(), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as {
      email?: string;
      profile_id?: string;
      anggota_id?: string;
      nama?: string;
      peran_hari_ini?: string;
      mode?: 'assign' | 'self_assign';
      catatan?: string;
    };
    const nextRole = normalizeDailyFieldRole(body.peran_hari_ini);
    if (!nextRole) {
      res.status(400).json({ error: 'Peran harian tidak valid.' });
      return;
    }
    const current = req.currentUser!;
    const mode = body.mode === 'self_assign' ? 'self_assign' : 'assign';
    const db = loadDatabase();
    if (!db.rotasi_mandor.penugasan_harian) db.rotasi_mandor.penugasan_harian = {};
    const selfEmailKey = (current.email || current.id).trim().toLowerCase();
    const isActiveDailyMandor =
      db.rotasi_mandor.penugasan_harian[selfEmailKey]?.peran_hari_ini === 'mandor' ||
      (db.rotasi_mandor.anggota || []).some(
        (a) =>
          (a.is_mandor_aktif || a.peran_hari_ini === 'mandor') &&
          a.email.trim().toLowerCase() === selfEmailKey
      );
    const isManager =
      current.role === 'admin_aplikasi' ||
      current.role === 'staf_teknik' ||
      current.role === 'admin_kantor' ||
      current.role === 'mandor' ||
      isActiveDailyMandor;
    if (mode === 'assign' && !isManager) {
      res.status(403).json({
        error: 'Hanya Admin Aplikasi, Staf Teknik, Admin Kantor, atau Mandor Aktif yang dapat mengatur penugasan harian.',
      });
      return;
    }

    const targetEmail = String(mode === 'self_assign' ? current.email : body.email || '').trim();
    const targetProfileId = String(mode === 'self_assign' ? current.id : body.profile_id || '').trim();
    const targetAnggotaId = String(body.anggota_id || '').trim();
    const targetNama = String(
      mode === 'self_assign' ? current.nama_lengkap : body.nama || targetEmail || 'Pekerja Lapangan'
    ).trim();
    const key = (targetEmail || targetProfileId || targetNama).trim().toLowerCase();
    const { tanggal: today } = getWibNow();
    const now = new Date().toISOString();

    const prevEntry = db.rotasi_mandor.penugasan_harian[key];
    const source: PenugasanHarianEntry['source'] =
      mode === 'self_assign'
        ? 'self_assign'
        : current.role === 'admin_aplikasi'
          ? 'admin_aplikasi'
          : current.role === 'staf_teknik'
            ? 'staf_teknik'
            : current.role === 'admin_kantor'
              ? 'admin_kantor'
              : 'mandor';

    const entry: PenugasanHarianEntry = {
      key,
      email: targetEmail || key,
      profile_id: targetProfileId || prevEntry?.profile_id,
      anggota_id: targetAnggotaId || prevEntry?.anggota_id,
      nama: targetNama,
      peran_hari_ini: nextRole,
      tanggal: today,
      updated_at: now,
      updated_by: `${current.nama_lengkap} (${mode === 'self_assign' ? 'Self-Assign' : ROLE_LABELS[current.role]})`,
      source,
    };
    db.rotasi_mandor.penugasan_harian[key] = entry;
    db.rotasi_mandor.anggota = (db.rotasi_mandor.anggota || []).map((a) => {
      const aKey = (a.email || a.nama).trim().toLowerCase();
      const matched =
        (Boolean(targetAnggotaId) && a.id === targetAnggotaId) ||
        aKey === key ||
        a.nama.trim().toLowerCase() === targetNama.toLowerCase();
      if (!matched) return a;
      entry.anggota_id = a.id;
      return {
        ...a,
        peran_hari_ini: nextRole,
        is_mandor_aktif: nextRole === 'mandor',
        tanggal_ditunjuk: nextRole === 'mandor' ? today : a.tanggal_ditunjuk,
      };
    });
    const matchedUser = db.users.find(
      (u) =>
        (Boolean(targetProfileId) && u.id === targetProfileId) ||
        (Boolean(targetEmail) && u.email.trim().toLowerCase() === targetEmail.toLowerCase())
    );
    if (matchedUser) {
      matchedUser.peran_hari_ini = nextRole;
    }
    db.rotasi_mandor.riwayat.unshift({
      id: `rot-${crypto.randomUUID().slice(0, 8)}`,
      tanggal: today,
      nama_tim: db.rotasi_mandor.nama_tim,
      mandor_baru_nama: `${targetNama} → ${DAILY_FIELD_ROLE_LABELS[nextRole]}`,
      mandor_sebelumnya_nama: prevEntry
        ? DAILY_FIELD_ROLE_LABELS[prevEntry.peran_hari_ini]
        : 'Tugas Awal',
      ditunjuk_oleh: entry.updated_by,
      catatan: String(body.catatan || '').trim() || `Penugasan harian diubah menjadi ${DAILY_FIELD_ROLE_LABELS[nextRole]}`,
      created_at: now,
    });
    db.rotasi_mandor.updated_at = now;
    appendAuditLog(
      db,
      current,
      'UPDATE',
      'Rotasi Peran Harian',
      entry.profile_id || entry.anggota_id || key,
      `${targetNama} ditetapkan sebagai ${DAILY_FIELD_ROLE_LABELS[nextRole]}`
    );
    saveDatabase(db);
    res.json({ entry, rotasi_mandor: db.rotasi_mandor });
  });

  app.post('/api/manifest-keberangkatan', requireAuth(), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const namaArmada = String(body.nama_armada || '').trim();
    const mandorNama = String(body.mandor_nama || '').trim();
    const tujuanProyek = String(body.tujuan_proyek || '').trim();
    if (!namaArmada || !mandorNama || !tujuanProyek) {
      res.status(400).json({ error: 'Armada, Mandor, dan tujuan proyek wajib diisi.' });
      return;
    }
    const db = loadDatabase();
    if (!Array.isArray(db.manifest_keberangkatan)) db.manifest_keberangkatan = [];
    const { tanggal, jam } = getWibNow();
    const now = new Date().toISOString();
    const entry: ManifestKeberangkatan = {
      id: `mnf-${crypto.randomUUID().slice(0, 8)}`,
      tanggal: String(body.tanggal || tanggal),
      waktu_berangkat: String(body.waktu_berangkat || `${jam.slice(0, 5)} WIB`),
      armada_id: String(body.armada_id || ''),
      nama_armada: namaArmada,
      plat_nomor: String(body.plat_nomor || '').trim(),
      driver_nama: String(body.driver_nama || req.currentUser!.nama_lengkap).trim(),
      mandor_nama: mandorNama,
      laden_list: Array.isArray(body.laden_list) ? body.laden_list.map((v) => String(v).trim()).filter(Boolean) : [],
      karyawan_list: Array.isArray(body.karyawan_list) ? body.karyawan_list.map((v) => String(v).trim()).filter(Boolean) : [],
      proyek_id: body.proyek_id ? String(body.proyek_id) : undefined,
      tujuan_proyek: tujuanProyek,
      status: (['Siap Berangkat', 'Di Lapangan', 'Kembali'].includes(String(body.status))
        ? body.status
        : 'Siap Berangkat') as ManifestStatus,
      catatan: String(body.catatan || '').trim(),
      created_by: req.currentUser!.nama_lengkap,
      created_by_role: req.currentUser!.role,
      created_at: now,
      updated_at: now,
    };
    db.manifest_keberangkatan.unshift(entry);
    saveDatabase(db);
    res.status(201).json(entry);
  });

  app.patch('/api/manifest-keberangkatan/:id', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    if (!Array.isArray(db.manifest_keberangkatan)) db.manifest_keberangkatan = [];
    const target = db.manifest_keberangkatan.find((m) => m.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Manifest tidak ditemukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (['Siap Berangkat', 'Di Lapangan', 'Kembali'].includes(String(body.status))) {
      target.status = body.status as ManifestStatus;
    }
    if (body.catatan !== undefined) target.catatan = String(body.catatan).trim();
    if (body.mandor_nama !== undefined && String(body.mandor_nama).trim()) {
      target.mandor_nama = String(body.mandor_nama).trim();
    }
    target.updated_at = new Date().toISOString();
    saveDatabase(db);
    res.json(target);
  });

  app.post('/api/alat-dibawa', requireAuth(), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const namaProyek = String(body.nama_proyek || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items: AlatDibawaItem[] = rawItems
      .map((raw, idx) => {
        const obj = (raw || {}) as Record<string, unknown>;
        const sourceType = (
          obj.source_type === 'inventaris' || obj.source_type === 'material'
            ? obj.source_type
            : undefined
        ) as 'inventaris' | 'material' | undefined;
        return {
          id: `alt-item-${Date.now().toString(36)}-${idx}`,
          source_type: sourceType,
          source_id: obj.source_id ? String(obj.source_id) : undefined,
          nama_alat: String(obj.nama_alat || '').trim(),
          qty: Math.max(1, Number(obj.qty || 1)),
          satuan: String(obj.satuan || 'Unit').trim() || 'Unit',
          kondisi_awal: (['Baik', 'Perlu Dicek', 'Rusak', 'Hilang'].includes(String(obj.kondisi_awal))
            ? obj.kondisi_awal
            : 'Baik') as AlatDibawaKondisi,
        };
      })
      .filter((i) => Boolean(i.nama_alat));
    if (!namaProyek || items.length === 0) {
      res.status(400).json({ error: 'Pilih proyek dan masukkan minimal 1 alat.' });
      return;
    }
    const db = loadDatabase();
    if (!Array.isArray(db.alat_dibawa)) db.alat_dibawa = [];
    if (!Array.isArray(db.inventaris_fasilitas)) db.inventaris_fasilitas = [];
    const { tanggal, jam } = getWibNow();
    const now = new Date().toISOString();

    for (const item of items) {
      const invTarget =
        item.source_type !== 'material'
          ? db.inventaris_fasilitas.find(
              (f) =>
                (item.source_id && f.id === item.source_id) ||
                f.nama_item.trim().toLowerCase() === item.nama_alat.trim().toLowerCase()
            )
          : undefined;
      if (invTarget) {
        if (item.source_id && invTarget.jumlah < item.qty) {
          res.status(400).json({
            error: `Stok "${invTarget.nama_item}" tersisa ${invTarget.jumlah} unit, tidak cukup untuk ${item.qty} unit.`,
          });
          return;
        }
        item.source_type = 'inventaris';
        item.source_id = invTarget.id;
        invTarget.jumlah = Math.max(0, Number(invTarget.jumlah || 0) - item.qty);
        invTarget.updated_at = now;
        continue;
      }
      const matTarget = db.material.find(
        (m) =>
          (item.source_id && m.id === item.source_id) ||
          m.nama_material.trim().toLowerCase() === item.nama_alat.trim().toLowerCase()
      );
      if (matTarget) {
        if (item.source_id && matTarget.stok_saat_ini < item.qty) {
          res.status(400).json({
            error: `Stok "${matTarget.nama_material}" tersisa ${matTarget.stok_saat_ini} ${matTarget.satuan}.`,
          });
          return;
        }
        item.source_type = 'material';
        item.source_id = matTarget.id;
        matTarget.stok_saat_ini = Math.max(0, Number(matTarget.stok_saat_ini || 0) - item.qty);
        matTarget.updated_at = now;
      }
    }

    const entry: AlatDibawaLog = {
      id: `alt-${crypto.randomUUID().slice(0, 8)}`,
      tanggal: String(body.tanggal || tanggal),
      waktu: `${jam.slice(0, 5)} WIB`,
      proyek_id: body.proyek_id ? String(body.proyek_id) : undefined,
      nama_proyek: namaProyek,
      armada_nama: String(body.armada_nama || '-').trim(),
      mandor_nama: String(body.mandor_nama || '-').trim(),
      pelapor_nama: req.currentUser!.nama_lengkap,
      pelapor_role: req.currentUser!.role,
      items,
      status: 'Menunggu Konfirmasi',
      catatan: String(body.catatan || '').trim(),
      stock_deducted: true,
      stock_restored: false,
      created_at: now,
      updated_at: now,
    };
    db.alat_dibawa.unshift(entry);
    saveDatabase(db);
    res.status(201).json(entry);
  });

  app.patch('/api/alat-dibawa/:id', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    if (!Array.isArray(db.alat_dibawa)) db.alat_dibawa = [];
    if (!Array.isArray(db.inventaris_fasilitas)) db.inventaris_fasilitas = [];
    const target = db.alat_dibawa.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Catatan alat dibawa tidak ditemukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    if (Array.isArray(body.items)) {
      const incoming = body.items as Array<Record<string, unknown>>;
      target.items = target.items.map((item) => {
        const found = incoming.find((i) => String(i.id || '') === item.id);
        if (!found) return item;
        return {
          ...item,
          kondisi_akhir: (['Baik', 'Perlu Dicek', 'Rusak', 'Hilang'].includes(String(found.kondisi_akhir))
            ? found.kondisi_akhir
            : item.kondisi_akhir) as AlatDibawaKondisi | undefined,
          catatan_kondisi: found.catatan_kondisi !== undefined ? String(found.catatan_kondisi).trim() : item.catatan_kondisi,
        };
      });
    }
    if (['Menunggu Konfirmasi', 'Keluar di Lapangan', 'Dikembalikan'].includes(String(body.status))) {
      const nextStatus = body.status as AlatDibawaStatus;
      const prevStatus = target.status;
      target.status = nextStatus;
      if (nextStatus === 'Keluar di Lapangan') {
        target.dikonfirmasi_oleh = `${req.currentUser!.nama_lengkap} (${ROLE_LABELS[req.currentUser!.role]})`;
        target.dikonfirmasi_at = now;
      } else if (nextStatus === 'Dikembalikan') {
        target.dikembalikan_oleh = `${req.currentUser!.nama_lengkap} (${ROLE_LABELS[req.currentUser!.role]})`;
        target.dikembalikan_at = now;
        if (prevStatus !== 'Dikembalikan' && target.stock_deducted && !target.stock_restored) {
          for (const item of target.items) {
            if (item.kondisi_akhir === 'Hilang') continue;
            const invTarget =
              item.source_type !== 'material'
                ? db.inventaris_fasilitas.find(
                    (f) =>
                      (item.source_id && f.id === item.source_id) ||
                      f.nama_item.trim().toLowerCase() === item.nama_alat.trim().toLowerCase()
                  )
                : undefined;
            if (invTarget) {
              invTarget.jumlah = Math.max(0, Number(invTarget.jumlah || 0) + item.qty);
              invTarget.updated_at = now;
              continue;
            }
            const matTarget = db.material.find(
              (m) =>
                (item.source_id && m.id === item.source_id) ||
                m.nama_material.trim().toLowerCase() === item.nama_alat.trim().toLowerCase()
            );
            if (matTarget) {
              matTarget.stok_saat_ini = Math.max(0, Number(matTarget.stok_saat_ini || 0) + item.qty);
              matTarget.updated_at = now;
            }
          }
          target.stock_restored = true;
        }
      }
    }
    target.updated_at = now;
    saveDatabase(db);
    res.json(target);
  });

  app.post('/api/inventaris-fasilitas', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase() as unknown as Record<string, unknown> & {
      inventaris_fasilitas?: Array<Record<string, unknown>>;
    };
    if (!Array.isArray(db.inventaris_fasilitas)) db.inventaris_fasilitas = [];
    const body = (req.body || {}) as Record<string, unknown>;
    const namaItem = String(body.nama_item || '').trim();
    if (!namaItem) {
      res.status(400).json({ error: 'Nama fasilitas/alat wajib diisi.' });
      return;
    }
    const now = new Date().toISOString();
    const item = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      kode_inventaris: String(
        body.kode_inventaris || `FAS-${String(db.inventaris_fasilitas.length + 1).padStart(3, '0')}`
      )
        .trim()
        .toUpperCase(),
      nama_item: namaItem,
      kategori: String(body.kategori || 'Alat Kerja'),
      lokasi: String(body.lokasi || 'Gudang Utama').trim(),
      jumlah: Math.max(1, Number(body.jumlah || 1)),
      kondisi: String(body.kondisi || 'Baik'),
      jadwal_cek_berikutnya: String(body.jadwal_cek_berikutnya || now.slice(0, 10)),
      terakhir_dicek: now.slice(0, 10),
      catatan: String(body.catatan || '').trim(),
      petugas: req.currentUser!.nama_lengkap,
      updated_at: now,
    };
    db.inventaris_fasilitas.unshift(item);
    saveDatabase(db as unknown as DatabaseState);
    res.status(201).json(item);
  });

  app.patch('/api/inventaris-fasilitas/:id', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase() as unknown as Record<string, unknown> & {
      inventaris_fasilitas?: Array<Record<string, unknown>>;
    };
    if (!Array.isArray(db.inventaris_fasilitas)) db.inventaris_fasilitas = [];
    const target = db.inventaris_fasilitas.find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Data inventaris tidak ditemukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    if (body.kondisi) target.kondisi = String(body.kondisi);
    if (body.jumlah !== undefined) target.jumlah = Math.max(0, Number(body.jumlah) || 0);
    if (body.catatan !== undefined) target.catatan = String(body.catatan).trim();
    if (body.jadwal_cek_berikutnya) target.jadwal_cek_berikutnya = String(body.jadwal_cek_berikutnya);
    target.terakhir_dicek = now.slice(0, 10);
    target.petugas = req.currentUser!.nama_lengkap;
    target.updated_at = now;
    saveDatabase(db as unknown as DatabaseState);
    res.json(target);
  });

  app.post('/api/pengajuan-alat', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase() as unknown as Record<string, unknown> & {
      pengajuan_alat?: Array<Record<string, unknown>>;
    };
    if (!Array.isArray(db.pengajuan_alat)) db.pengajuan_alat = [];
    const body = (req.body || {}) as Record<string, unknown>;
    const namaAlat = String(body.nama_alat || '').trim();
    if (!namaAlat) {
      res.status(400).json({ error: 'Nama item pengajuan wajib diisi.' });
      return;
    }
    const qty = Math.max(1, Number(body.qty || 1));
    const harga = Math.max(0, Number(body.estimasi_harga_satuan || 0));
    const kategoriInput = String(body.kategori || 'Beli Alat').trim();
    const kodePrefix = /armada baru|pembelian armada/i.test(kategoriInput)
      ? 'REQ-ARM'
      : /servis|oli|ban|crane|bengkel|kendaraan/i.test(kategoriInput)
      ? 'REQ-SRV'
      : 'REQ-ALT';
    const now = new Date().toISOString();
    const item = {
      id: `pga-${crypto.randomUUID().slice(0, 8)}`,
      tanggal: now.slice(0, 10),
      kode_pengajuan: `${kodePrefix}-${String(db.pengajuan_alat.length + 1).padStart(3, '0')}`,
      nama_alat: namaAlat,
      kategori: kategoriInput,
      qty,
      satuan: String(body.satuan || 'Unit').trim(),
      estimasi_harga_satuan: harga,
      total_estimasi: qty * harga,
      proyek_terkait: String(body.proyek_terkait || '-').trim(),
      prioritas: (body.prioritas as 'Normal' | 'Mendesak' | 'Kritis') || 'Normal',
      keterangan: String(body.keterangan || '').trim(),
      status: 'Menunggu Persetujuan',
      diajukan_oleh: `${req.currentUser!.nama_lengkap} (${ROLE_LABELS[req.currentUser!.role]})`,
      created_at: now,
      updated_at: now,
    };
    db.pengajuan_alat.unshift(item);
    appendAuditLog(
      db as never,
      req.currentUser!,
      'CREATE',
      'Pengajuan',
      item.id,
      `${item.kode_pengajuan} · ${item.kategori}: ${item.nama_alat} — Rp ${item.total_estimasi.toLocaleString('id-ID')}`
    );
    saveDatabase(db as never);
    res.status(201).json(item);
  });

  app.patch('/api/pengajuan-alat/:id', requireAuth(['direktur_utama', 'direktur_keuangan', 'admin_kantor']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const list = (db as unknown as { pengajuan_alat?: Array<Record<string, unknown>> }).pengajuan_alat || [];
    const target = list.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    const prevStatus = String(target.status || '');
    if (body.status) target.status = String(body.status);
    if (body.catatan_keuangan !== undefined) target.catatan_keuangan = String(body.catatan_keuangan).trim();
    target.disetujui_oleh = `${req.currentUser!.nama_lengkap} (${ROLE_LABELS[req.currentUser!.role]})`;
    target.updated_at = now;

    let syncedExpenseStatus: 'Dibayar' | 'Disetujui' | null = null;
    const isNowApproved =
      target.status === 'Disetujui Direktur' || target.status === 'Disetujui Keuangan';
    const wasAlreadyApprovedOrSynced =
      prevStatus === 'Disetujui Direktur' ||
      prevStatus === 'Disetujui Keuangan' ||
      prevStatus === 'Dibeli';

    if (isNowApproved && !wasAlreadyApprovedOrSynced && Boolean(body.auto_sync_expense !== false)) {
      const combinedText = `${target.kategori || ''} ${target.nama_alat || ''} ${target.keterangan || ''}`.toLowerCase();
      const autoKategori =
        /pembelian armada|beli armada|armada baru|unit baru|beli truk|beli mobil|truk baru|mobil baru|pick up baru|innova baru|pengadaan armada|pengadaan kendaraan/.test(
          combinedText
        )
          ? 'Pembelian Armada'
          : /servis|service|ganti oli|oli mesin|oli gardan|ganti ban|ban baru|crane|bengkel|perbaikan kendaraan|perbaikan armada|armada|kendaraan|truk|mobil/.test(
              combinedText
            )
          ? 'Servis Kendaraan'
          : 'Beli Alat';
      const nominal = Math.max(0, Number(target.total_estimasi) || 0);
      const uraian = `${target.kode_pengajuan} · ${target.nama_alat} (${target.qty} ${target.satuan})${target.keterangan ? ` — ${target.keterangan}` : ''}`;
      const lokasiProyek = String(target.proyek_terkait || 'Operasional Gudang');
      const expId = `exp-${crypto.randomUUID().slice(0, 8)}`;

      const sortedRek = [...db.rekening].sort(
        (a, b) => Number(b.saldo_berjalan || 0) - Number(a.saldo_berjalan || 0)
      );
      const chosenRek = nominal > 0 ? sortedRek.find((r) => Number(r.saldo_berjalan || 0) >= nominal) : undefined;
      let paidSuccessfully = false;

      if (chosenRek && nominal > 0) {
        try {
          recordCashFlow(db, {
            tanggal: now.slice(0, 10),
            rekening_id: chosenRek.id,
            tipe: 'KELUAR',
            kategori: autoKategori,
            nominal,
            keterangan: `${uraian} (${lokasiProyek})`,
            referensi_modul: 'Pengeluaran',
            referensi_id: expId,
            user: req.currentUser!,
          });
          paidSuccessfully = true;
        } catch {
          paidSuccessfully = false;
        }
      }

      db.pengeluaran.unshift({
        id: expId,
        tanggal: now.slice(0, 10),
        kategori: autoKategori,
        uraian,
        lokasi_proyek: lokasiProyek,
        nominal,
        status: paidSuccessfully ? 'Dibayar' : 'Disetujui',
        catatan_approval: String(target.catatan_keuangan || `Disetujui (ACC) oleh ${ROLE_LABELS[req.currentUser!.role]}`),
        rekening_id: paidSuccessfully && chosenRek ? chosenRek.id : undefined,
        created_by: req.currentUser!.id,
        created_by_name: req.currentUser!.nama_lengkap,
        approved_by: req.currentUser!.id,
        approved_by_name: req.currentUser!.nama_lengkap,
        approved_at: now,
        paid_at: paidSuccessfully ? now : undefined,
        created_at: now,
      });

      syncedExpenseStatus = paidSuccessfully ? 'Dibayar' : 'Disetujui';
      appendAuditLog(
        db,
        req.currentUser!,
        paidSuccessfully ? 'PAY' : 'CREATE',
        'Pengeluaran',
        expId,
        `Auto-sinkron ACC ${target.kode_pengajuan} (${autoKategori}): ${target.nama_alat} — Rp ${nominal.toLocaleString('id-ID')}`
      );
    }

    appendAuditLog(
      db,
      req.currentUser!,
      target.status === 'Ditolak' ? 'REJECT' : isNowApproved ? 'APPROVE' : 'UPDATE',
      'Pengajuan',
      String(target.id),
      `${target.kode_pengajuan} · ${target.nama_alat} (${prevStatus} → ${target.status})`
    );
    saveDatabase(db);
    res.json({ ...target, synced_expense_status: syncedExpenseStatus });
  });

  // --- OCR EKSTRAKSI MATERIAL DARI FOTO / SCAN SURAT JALAN (GEMINI SERVER-SIDE) ---
  app.post('/api/ocr/material', async (req, res) => {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Layanan OCR server belum dikonfigurasi (GEMINI_API_KEY belum tersedia).',
      });
      return;
    }

    const { imageDataUrl, hint } = req.body as { imageDataUrl?: string; hint?: string };
    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      res.status(400).json({ error: 'Data gambar hasil scan wajib dikirim.' });
      return;
    }

    const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Format gambar OCR harus PNG, JPEG, atau WEBP.' });
      return;
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2].replace(/\s+/g, '');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Anda adalah mesin OCR dokumen teknik kelistrikan & konstruksi PT SMSI (Surat Jalan / Daftar Material / Reservasi PLN). Baca seluruh teks pada foto dokumen secara akurat dan ekstrak setiap baris material beserta jumlah/satuannya (contoh: "120 m", "4 unit", "10 pcs", "2 btg"). Abaikan judul kop surat, tanggal, tanda tangan, atau nomor urut baris.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: `Ekstrak seluruh nama material dan jumlah unitnya dari dokumen berikut${hint ? ` (${hint})` : ''}. Kembalikan JSON valid sesuai skema.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              raw_text: {
                type: 'string',
                description: 'Ringkasan teks mentah baris-baris yang terbaca dari dokumen.',
              },
              items: {
                type: 'array',
                description: 'Daftar material dan jumlah yang berhasil diekstrak.',
                items: {
                  type: 'object',
                  properties: {
                    nama_material: {
                      type: 'string',
                      description: 'Nama lengkap material / barang.',
                    },
                    jumlah: {
                      type: 'string',
                      description: 'Jumlah beserta satuannya bila ada (misal 120 m, 5 unit).',
                    },
                  },
                  required: ['nama_material', 'jumlah'],
                },
              },
            },
            required: ['raw_text', 'items'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson) as {
        raw_text?: string;
        items?: Array<{ nama_material?: string; jumlah?: string }>;
      };

      const cleanItems = (Array.isArray(parsed.items) ? parsed.items : [])
        .map((item) => ({
          nama_material: String(item.nama_material || '').trim(),
          jumlah: String(item.jumlah || '').trim(),
        }))
        .filter((item) => item.nama_material.length > 0);

      res.json({
        raw_text: String(parsed.raw_text || '').trim(),
        items: cleanItems,
        engine: 'gemini',
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Gagal memproses OCR Gemini: ${err.message}`
            : 'Gagal memproses OCR dokumen.',
      });
    }
  });

  // Vite / Static Frontend
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server PT SMSI berjalan di http://localhost:${PORT}`);
    });
  } else {
    const httpServer = http.createServer(app);
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Server PT SMSI berjalan di http://localhost:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Gagal memulai server PT SMSI:', err);
  process.exit(1);
});
