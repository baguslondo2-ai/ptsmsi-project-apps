import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_ROLE_PERMISSIONS,
  type AbsensiRecord,
  type AppDataset,
  type ArusKas,
  type ArusKasTipe,
  type AuditAction,
  type AuditLog,
  type KinerjaKaryawan,
  type ModuleId,
  type PengaturanAbsensi,
  type UserProfile,
  type UserRole,
} from '../src/types/index.ts';
import {
  createInitialAlatDibawa,
  createInitialInventarisFasilitas,
  createInitialLaporanLaden,
  createInitialManifestKeberangkatan,
  createInitialPengajuanAlat,
  createInitialProyekList,
  createInitialRotasiMandor,
} from '../src/utils/divisionSeeds.ts';
import { buildFleetAlerts, createDefault12FleetUnits } from '../src/utils/fleetMaintenance.ts';

export interface StoredUser extends UserProfile {
  password_salt: string;
  password_hash: string;
  password_plain?: string;
}

export interface DatabaseState extends AppDataset {
  users: StoredUser[];
  role_permissions: Record<UserRole, ModuleId[]>;
  pengaturan_absensi: PengaturanAbsensi;
  absensi: AbsensiRecord[];
  kinerja_karyawan: KinerjaKaryawan[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

export function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function getRelativeDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function buildSeedUsers(now: string): StoredUser[] {
  const specs: Array<{
    id: string;
    email: string;
    nama_lengkap: string;
    role: UserRole;
    jabatan: string;
    karyawan_id?: string;
  }> = [
    {
      id: 'usr-demo-admin_aplikasi',
      email: 'superadmin@smsi.co.id',
      nama_lengkap: 'Super Admin PT SMSI',
      role: 'admin_aplikasi',
      jabatan: 'Admin Aplikasi (Super Admin)',
    },
    {
      id: 'usr-demo-direktur_utama',
      email: 'dirut@smsi.co.id',
      nama_lengkap: 'Adib Setiawan',
      role: 'direktur_utama',
      jabatan: 'Direktur Utama (Executive Report View)',
    },
    {
      id: 'usr-demo-direktur_teknik',
      email: 'dirtek@smsi.co.id',
      nama_lengkap: 'Ir. Bagus Pratama',
      role: 'direktur_teknik',
      jabatan: 'Direktur Teknik',
    },
    {
      id: 'usr-demo-direktur_keuangan',
      email: 'dirkeu@smsi.co.id',
      nama_lengkap: 'Rina Wijaya',
      role: 'direktur_keuangan',
      jabatan: 'Direktur Keuangan',
    },
    {
      id: 'usr-demo-admin_kantor',
      email: 'admin@smsi.co.id',
      nama_lengkap: 'Admin Kantor PT SMSI',
      role: 'admin_kantor',
      jabatan: 'Admin Kantor (Rekap Laporan)',
    },
    {
      id: 'usr-demo-kepala_gudang',
      email: 'kapgudang@smsi.co.id',
      nama_lengkap: 'Siti Aminah',
      role: 'kepala_gudang',
      jabatan: 'Kepala Gudang',
    },
    {
      id: 'usr-demo-staf_gudang',
      email: 'stafgudang@smsi.co.id',
      nama_lengkap: 'Rizky Maulana',
      role: 'staf_gudang',
      jabatan: 'Staf Gudang',
    },
    {
      id: 'usr-demo-kepala_mandor',
      email: 'kapmandor@smsi.co.id',
      nama_lengkap: 'Budi Santoso',
      role: 'kepala_mandor',
      jabatan: 'Kepala Mandor',
    },
    {
      id: 'usr-demo-mandor',
      email: 'mandor@smsi.co.id',
      nama_lengkap: 'Eko Saputra',
      role: 'mandor',
      jabatan: 'Mandor Lapangan',
    },
    {
      id: 'usr-demo-laden',
      email: 'laden@smsi.co.id',
      nama_lengkap: 'Joko Susilo',
      role: 'laden',
      jabatan: 'Laden Lapangan',
    },
    {
      id: 'usr-demo-karyawan_lapangan',
      email: 'karyawan@smsi.co.id',
      nama_lengkap: 'Rahmat Hidayat',
      role: 'karyawan_lapangan',
      jabatan: 'Karyawan Lapangan',
      karyawan_id: 'kar-02',
    },
    {
      id: 'usr-demo-driver',
      email: 'driver@smsi.co.id',
      nama_lengkap: 'Hendra Wijaya',
      role: 'driver',
      jabatan: 'Driver Armada',
    },
  ];

  return specs.map((s) => {
    const defaultDemoPass =
      s.role === 'admin_aplikasi' || s.role === 'admin_kantor' ? 'Admin2026!' : 'Smsi2026!';
    const { salt, hash } = hashPassword(defaultDemoPass);
    return {
      ...s,
      status_akun: 'Aktif',
      created_at: now,
      password_salt: salt,
      password_hash: hash,
      password_plain: defaultDemoPass,
    };
  });
}

function createInitialSeed(): DatabaseState {
  const now = new Date().toISOString();
  const rekBniId = 'rek-bni-01';
  const rekBcaId = 'rek-bca-02';
  const rekKasId = 'rek-kas-03';

  const kar1 = 'kar-01';
  const kar2 = 'kar-02';
  const kar3 = 'kar-03';
  const kar4 = 'kar-04';
  const kar5 = 'kar-05';

  const mat1 = 'mat-01';
  const mat2 = 'mat-02';
  const mat3 = 'mat-03';
  const mat4 = 'mat-04';

  const arm1 = 'arm-01';
  const arm2 = 'arm-02';
  const arm3 = 'arm-03';

  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  return {
    users: buildSeedUsers(now),
    role_permissions: structuredClone(DEFAULT_ROLE_PERMISSIONS),
    rekening: [
      {
        id: rekBniId,
        nama_bank: 'Bank BNI Operasional',
        nomor_rekening: '0842-9910-221 (Giro Operasional PLN)',
        saldo_awal: 320000000,
        saldo_berjalan: 368450000,
        created_at: now,
      },
      {
        id: rekBcaId,
        nama_bank: 'Bank BCA Proyek',
        nomor_rekening: '4490-1128-908 (Rekening Proyek & Payroll)',
        saldo_awal: 185000000,
        saldo_berjalan: 142300000,
        created_at: now,
      },
      {
        id: rekKasId,
        nama_bank: 'Kas Tunai Kantor',
        nomor_rekening: 'PETTY-CASH-01 (Kas Lapangan Kantor)',
        saldo_awal: 25000000,
        saldo_berjalan: 16750000,
        created_at: now,
      },
    ],
    arus_kas: [
      {
        id: 'ak-01',
        tanggal: getRelativeDate(-14),
        rekening_id: rekBniId,
        nama_bank: 'Bank BNI Operasional',
        tipe: 'MASUK',
        kategori: 'Termin Proyek PLN',
        nominal: 145000000,
        keterangan: 'Pencairan Termin 2 Proyek SUTM 20kV PLN UP3 Cikokol',
        referensi_modul: 'Manual',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
      {
        id: 'ak-02',
        tanggal: getRelativeDate(-10),
        rekening_id: rekBniId,
        nama_bank: 'Bank BNI Operasional',
        tipe: 'KELUAR',
        kategori: 'Material',
        nominal: 64500000,
        keterangan: 'Pembelian Kabel TIC 2x10mm & Tiang Besi 7m',
        referensi_modul: 'Material',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
      {
        id: 'ak-03',
        tanggal: getRelativeDate(-7),
        rekening_id: rekBcaId,
        nama_bank: 'Bank BCA Proyek',
        tipe: 'KELUAR',
        kategori: 'Jaringan',
        nominal: 28700000,
        keterangan: 'Sewa Crane & Penarikan Jaringan Penyulang Merak',
        referensi_modul: 'Pengeluaran',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
      {
        id: 'ak-04',
        tanggal: getRelativeDate(-5),
        rekening_id: rekBcaId,
        nama_bank: 'Bank BCA Proyek',
        tipe: 'KELUAR',
        kategori: 'Instalasi',
        nominal: 14000000,
        keterangan: 'Pemasangan Panel PHB-TR & Grounding Gardu Sisipan',
        referensi_modul: 'Pengeluaran',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
      {
        id: 'ak-05',
        tanggal: getRelativeDate(-3),
        rekening_id: rekKasId,
        nama_bank: 'Kas Tunai Kantor',
        tipe: 'KELUAR',
        kategori: 'Makan & BBM',
        nominal: 4850000,
        keterangan: 'Uang Makan & BBM Tim Lapangan Proyek ULP Serpong',
        referensi_modul: 'Makan & BBM',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
      {
        id: 'ak-06',
        tanggal: getRelativeDate(-2),
        rekening_id: rekKasId,
        nama_bank: 'Kas Tunai Kantor',
        tipe: 'KELUAR',
        kategori: 'Armada',
        nominal: 3400000,
        keterangan: 'Servis Rutin Pickup Grand Max B 9123 SMS',
        referensi_modul: 'Armada',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
      {
        id: 'ak-07',
        tanggal: getRelativeDate(-1),
        rekening_id: rekBniId,
        nama_bank: 'Bank BNI Operasional',
        tipe: 'KELUAR',
        kategori: 'Kantor',
        nominal: 32050000,
        keterangan: 'Pembelian Perangkat Uji Megger & Operasional Kantor Pusat',
        referensi_modul: 'Pengeluaran',
        created_by: 'system',
        created_by_name: 'Sistem Awal',
        created_at: now,
      },
    ],
    kategori_pengeluaran: [
      { id: 'kat-1', nama: 'Jaringan', deskripsi: 'Penarikan SUTM, SUTR, dan penyambungan jaringan PLN', is_default: true },
      { id: 'kat-2', nama: 'Instalasi', deskripsi: 'Pemasangan gardu, panel PHB-TR, dan terminasi', is_default: true },
      { id: 'kat-3', nama: 'Kantor', deskripsi: 'Kebutuhan ATK, listrik, sewa kantor, dan administrasi', is_default: true },
      { id: 'kat-4', nama: 'Lain-lain (Sosial/Sipil)', deskripsi: 'Koordinasi lingkungan, perizinan warga, dan pekerjaan sipil', is_default: true },
    ],
    pengeluaran: [
      {
        id: 'exp-01',
        tanggal: getRelativeDate(-7),
        kategori: 'Jaringan',
        uraian: 'Sewa Crane & Penarikan Jaringan Penyulang Merak',
        lokasi_proyek: 'PLN UP3 Banten Utara — Penyulang Merak',
        nominal: 28700000,
        status: 'Dibayar',
        catatan_approval: 'Sesuai RAB termin 2, disetujui cair via Bank BCA Proyek',
        rekening_id: rekBcaId,
        created_by: 'system',
        created_by_name: 'Budi Santoso (Supervisor)',
        approved_by: 'system',
        approved_by_name: 'Adib Setiawan (Direktur)',
        approved_at: getRelativeDate(-7),
        paid_at: getRelativeDate(-7),
        created_at: now,
      },
      {
        id: 'exp-02',
        tanggal: getRelativeDate(-5),
        kategori: 'Instalasi',
        uraian: 'Pemasangan Panel PHB-TR & Grounding Gardu Sisipan',
        lokasi_proyek: 'PLN ULP Serpong — Gardu GD-142',
        nominal: 14000000,
        status: 'Dibayar',
        catatan_approval: 'Dokumen BA lengkap, dibayarkan via Bank BCA Proyek',
        rekening_id: rekBcaId,
        created_by: 'system',
        created_by_name: 'Budi Santoso (Supervisor)',
        approved_by: 'system',
        approved_by_name: 'Rina Wijaya (Admin Keuangan)',
        approved_at: getRelativeDate(-5),
        paid_at: getRelativeDate(-5),
        created_at: now,
      },
      {
        id: 'exp-03',
        tanggal: getRelativeDate(-1),
        kategori: 'Lain-lain (Sosial/Sipil)',
        uraian: 'Pekerjaan Sipil Pondasi Tiang Besi 7m & Koordinasi Warga',
        lokasi_proyek: 'PLN UP3 Cikokol — Cluster Panongan',
        nominal: 9750000,
        status: 'Disetujui',
        catatan_approval: 'Disetujui Direktur, siap dibayarkan via rekening kas/bank',
        created_by: 'system',
        created_by_name: 'Budi Santoso (Supervisor)',
        approved_by: 'system',
        approved_by_name: 'Adib Setiawan (Direktur)',
        approved_at: getRelativeDate(-1),
        created_at: now,
      },
      {
        id: 'exp-04',
        tanggal: getRelativeDate(0),
        kategori: 'Jaringan',
        uraian: 'Pengadaan Aksesoris Dead-End Clamp & Jasa Penarikan SR 3 Phase',
        lokasi_proyek: 'PLN ULP Teluknaga — Zona Industri',
        nominal: 16400000,
        status: 'Diajukan',
        created_by: 'system',
        created_by_name: 'Budi Santoso (Supervisor)',
        created_at: now,
      },
      {
        id: 'exp-05',
        tanggal: getRelativeDate(-2),
        kategori: 'Kantor',
        uraian: 'Perpanjangan Lisensi Software CAD & Cetak Dokumen Tender PLN',
        lokasi_proyek: 'Kantor Pusat PT SMSI',
        nominal: 3250000,
        status: 'Diajukan',
        created_by: 'system',
        created_by_name: 'Rina Wijaya (Admin Keuangan)',
        created_at: now,
      },
    ],
    karyawan: [
      { id: kar1, nik: 'SMSI-001', nama: 'Budi Santoso', jabatan: 'Supervisor Lapangan', divisi: 'Operasional Jaringan', no_hp: '0812-8890-1122', gaji_pokok: 6800000, status_aktif: true, created_at: now },
      { id: kar2, nik: 'SMSI-002', nama: 'Rahmat Hidayat', jabatan: 'Teknisi SUTM Senior', divisi: 'Operasional Jaringan', no_hp: '0813-4421-9087', gaji_pokok: 5200000, status_aktif: true, created_at: now },
      { id: kar3, nik: 'SMSI-003', nama: 'Dedi Kurniawan', jabatan: 'Teknisi SUTR & SR', divisi: 'Instalasi Gardu', no_hp: '0856-7712-3341', gaji_pokok: 4600000, status_aktif: true, created_at: now },
      { id: kar4, nik: 'SMSI-004', nama: 'Agus Prasetyo', jabatan: 'Driver Crane & Armada', divisi: 'Logistik & Armada', no_hp: '0819-0031-7752', gaji_pokok: 4300000, status_aktif: true, created_at: now },
      { id: kar5, nik: 'SMSI-005', nama: 'Siti Aminah', jabatan: 'Staff Administrasi & Gudang', divisi: 'Gudang & Logistik', no_hp: '0812-9930-5511', gaji_pokok: 4800000, status_aktif: true, created_at: now },
    ],
    makan_bbm: [
      {
        id: 'mb-01',
        tanggal: getRelativeDate(-3),
        karyawan_id: kar1,
        nama_karyawan: 'Budi Santoso',
        jenis: 'Uang Makan & BBM',
        nominal: 1650000,
        lokasi_proyek: 'PLN ULP Serpong',
        keterangan: 'BBM Pickup Grand Max & Uang Makan Tim (5 hari)',
        rekening_id: rekKasId,
        status_bayar: 'Dibayar',
        created_by: 'system',
        created_by_name: 'Budi Santoso',
        created_at: now,
      },
      {
        id: 'mb-02',
        tanggal: getRelativeDate(-2),
        karyawan_id: kar2,
        nama_karyawan: 'Rahmat Hidayat',
        jenis: 'Uang Makan',
        nominal: 850000,
        lokasi_proyek: 'PLN UP3 Cikokol',
        keterangan: 'Uang makan lembur penarikan kabel SUTM',
        rekening_id: rekKasId,
        status_bayar: 'Dibayar',
        created_by: 'system',
        created_by_name: 'Budi Santoso',
        created_at: now,
      },
      {
        id: 'mb-03',
        tanggal: getRelativeDate(-1),
        karyawan_id: kar4,
        nama_karyawan: 'Agus Prasetyo',
        jenis: 'BBM',
        nominal: 1200000,
        lokasi_proyek: 'PLN ULP Teluknaga',
        keterangan: 'Solar Truk Crane PLN pengangkutan tiang besi',
        status_bayar: 'Dicatat',
        created_by: 'system',
        created_by_name: 'Budi Santoso',
        created_at: now,
      },
    ],
    material: [
      { id: mat1, kode_material: 'PLN-TIC-10', nama_material: 'Kabel TIC 2x10mm', satuan: 'Meter', stok_saat_ini: 1450, stok_minimum: 500, harga_satuan_terakhir: 18500, lokasi_gudang: 'Gudang Utama Cikokol', updated_at: now },
      { id: mat2, kode_material: 'PLN-MCB-1P', nama_material: 'MCB 1 Phase', satuan: 'Unit', stok_saat_ini: 38, stok_minimum: 15, harga_satuan_terakhir: 145000, lokasi_gudang: 'Gudang Utama Cikokol', updated_at: now },
      { id: mat3, kode_material: 'PLN-KON-PC', nama_material: 'Konektor Piercing', satuan: 'Pcs', stok_saat_ini: 240, stok_minimum: 100, harga_satuan_terakhir: 38000, lokasi_gudang: 'Gudang Utama Cikokol', updated_at: now },
      { id: mat4, kode_material: 'PLN-TNG-7M', nama_material: 'Tiang Besi 7m', satuan: 'Batang', stok_saat_ini: 14, stok_minimum: 15, harga_satuan_terakhir: 1950000, lokasi_gudang: 'Yard Terbuka Serpong', updated_at: now },
    ],
    material_transaksi: [
      {
        id: 'mt-01',
        tanggal: getRelativeDate(-10),
        material_id: mat1,
        nama_material: 'Kabel TIC 2x10mm',
        satuan: 'Meter',
        tipe: 'PEMBELIAN',
        qty: 1000,
        harga_satuan: 18500,
        total_nilai: 18500000,
        proyek_jaringan: 'Stok Gudang PT SMSI',
        pembeli_supplier: 'PT Kabelindo Murni Tbk',
        rekening_id: rekBniId,
        keterangan: 'Restock kebutuhan sambungan rumah PLN',
        created_by: 'system',
        created_by_name: 'Staff Gudang',
        created_at: now,
      },
      {
        id: 'mt-02',
        tanggal: getRelativeDate(-4),
        material_id: mat1,
        nama_material: 'Kabel TIC 2x10mm',
        satuan: 'Meter',
        tipe: 'PEMAKAIAN',
        qty: 350,
        harga_satuan: 18500,
        total_nilai: 6475000,
        proyek_jaringan: 'PLN UP3 Cikokol — Cluster Panongan',
        pembeli_supplier: 'Tim Lapangan Budi Santoso',
        keterangan: 'Penarikan SR & SUTR Sektor Timur',
        created_by: 'system',
        created_by_name: 'Staff Gudang',
        created_at: now,
      },
      {
        id: 'mt-03',
        tanggal: getRelativeDate(-2),
        material_id: mat3,
        nama_material: 'Konektor Piercing',
        satuan: 'Pcs',
        tipe: 'PENJUALAN_SISA',
        qty: 40,
        harga_satuan: 42000,
        total_nilai: 1680000,
        proyek_jaringan: 'Sisa Proyek ULP Serpong',
        pembeli_supplier: 'CV Mitra Energi Jaya',
        rekening_id: rekKasId,
        keterangan: 'Penjualan material sisa proyek selesai',
        created_by: 'system',
        created_by_name: 'Staff Gudang',
        created_at: now,
      },
    ],
    armada: [
      { id: arm1, kode_unit: 'ARM-01', nama_unit: 'Pickup Grand Max B 9123 SMS', jenis: 'Kendaraan Operasional', plat_nomor: 'B 9123 SMS', pemegang: 'Budi Santoso', kondisi: 'Baik', created_at: now },
      { id: arm2, kode_unit: 'ARM-02', nama_unit: 'Truk Crane PLN', jenis: 'Kendaraan Operasional', plat_nomor: 'B 9480 PLN', pemegang: 'Agus Prasetyo', kondisi: 'Perlu Servis', created_at: now },
      { id: arm3, kode_unit: 'ALT-01', nama_unit: 'Tool Kit Jaringan', jenis: 'Alat Kerja Jaringan', plat_nomor: '-', pemegang: 'Rahmat Hidayat', kondisi: 'Baik', created_at: now },
    ],
    servis_armada: [
      {
        id: 'srv-01',
        tanggal: getRelativeDate(-2),
        armada_id: arm1,
        nama_unit: 'Pickup Grand Max B 9123 SMS',
        jenis_servis: 'Servis Berkala 40.000 KM & Ganti Kampas Rem',
        bengkel_vendor: 'Bengkel Resmi Daihatsu Tangerang',
        biaya: 3400000,
        keterangan: 'Penggantian oli mesin, filter udara, dan kampas rem depan',
        rekening_id: rekKasId,
        created_by: 'system',
        created_by_name: 'Admin Keuangan',
        created_at: now,
      },
      {
        id: 'srv-02',
        tanggal: getRelativeDate(-12),
        armada_id: arm3,
        nama_unit: 'Tool Kit Jaringan',
        jenis_servis: 'Kalibrasi Alat Uji & Penggantian Tang Press Hidrolik',
        bengkel_vendor: 'Balai Kalibrasi PLN Pusertif',
        biaya: 1850000,
        keterangan: 'Sertifikat kalibrasi tahunan untuk syarat K3 PLN',
        rekening_id: rekBcaId,
        created_by: 'system',
        created_by_name: 'Staff Gudang',
        created_at: now,
      },
    ],
    payroll: [
      {
        id: 'pay-01',
        bulan: currentMonth,
        tahun: currentYear,
        karyawan_id: kar1,
        nama_karyawan: 'Budi Santoso',
        jabatan: 'Supervisor Lapangan',
        gaji_pokok: 6800000,
        lembur: 950000,
        tunjangan: 1000000,
        potongan: 250000,
        total_bersih: 8500000,
        status: 'Disetujui',
        created_by: 'system',
        created_at: now,
      },
      {
        id: 'pay-02',
        bulan: currentMonth,
        tahun: currentYear,
        karyawan_id: kar2,
        nama_karyawan: 'Rahmat Hidayat',
        jabatan: 'Teknisi SUTM Senior',
        gaji_pokok: 5200000,
        lembur: 750000,
        tunjangan: 600000,
        potongan: 150000,
        total_bersih: 6400000,
        status: 'Draft',
        created_by: 'system',
        created_at: now,
      },
    ],
    piutang: [
      {
        id: 'piu-01',
        tanggal: getRelativeDate(-35),
        nama_pihak: 'PT PLN (Persero) UP3 Cikokol',
        nomor_invoice: 'INV/SMSI/2026/089',
        proyek: 'Pembangunan Jaringan SUTM 20kV Zona Industri',
        total_piutang: 185000000,
        terbayar: 85000000,
        sisa_piutang: 100000000,
        jatuh_tempo: getRelativeDate(-3),
        status: 'Lunas Sebagian',
        keterangan: 'Menunggu pelunasan termin final BASTP',
        created_by: 'system',
        created_at: now,
      },
      {
        id: 'piu-02',
        tanggal: getRelativeDate(-20),
        nama_pihak: 'PT PLN (Persero) ULP Serpong',
        nomor_invoice: 'INV/SMSI/2026/104',
        proyek: 'Rehabilitasi JTR & Pemasangan Gardu Sisipan GD-142',
        total_piutang: 92500000,
        terbayar: 0,
        sisa_piutang: 92500000,
        jatuh_tempo: getRelativeDate(4),
        status: 'Belum Lunas',
        keterangan: 'Dokumen penagihan sudah masuk loket keuangan ULP',
        created_by: 'system',
        created_at: now,
      },
      {
        id: 'piu-03',
        tanggal: getRelativeDate(-45),
        nama_pihak: 'PT PLN (Persero) UP3 Banten Utara',
        nomor_invoice: 'INV/SMSI/2026/071',
        proyek: 'Pemeliharaan Penyulang Merak Paket B',
        total_piutang: 145000000,
        terbayar: 145000000,
        sisa_piutang: 0,
        jatuh_tempo: getRelativeDate(-15),
        status: 'Lunas',
        keterangan: 'Lunas via transfer Bank BNI',
        created_by: 'system',
        created_at: now,
      },
    ],
    audit_logs: [
      {
        id: 'aud-01',
        waktu: now,
        user_id: 'system',
        user_name: 'Sistem PT SMSI',
        user_role: 'direktur_utama',
        aksi: 'CREATE',
        modul: 'Inisialisasi',
        entitas_id: 'system',
        ringkasan: 'Inisialisasi database operasional PT SMSI (Bank BNI, BCA, Kas Tunai & data master)',
      },
    ],
    pengaturan_absensi: buildDefaultPengaturanAbsensi(now),
    absensi: buildSeedAbsensi(now),
    kinerja_karyawan: buildSeedKinerja(now),
    proyek: createInitialProyekList(),
    pengajuan_alat: createInitialPengajuanAlat(),
    inventaris_fasilitas: createInitialInventarisFasilitas(),
    rotasi_mandor: createInitialRotasiMandor(),
    laporan_laden: createInitialLaporanLaden(),
    manifest_keberangkatan: createInitialManifestKeberangkatan(),
    alat_dibawa: createInitialAlatDibawa(),
    notifikasi: buildFleetAlerts(createDefault12FleetUnits()),
  };
}

function buildDefaultPengaturanAbsensi(now: string): PengaturanAbsensi {
  return {
    jam_masuk: '08:00',
    toleransi_terlambat_menit: 15,
    jam_pulang: '17:00',
    nama_lokasi: 'Kantor Pusat & Gudang PT SMSI (Cikokol)',
    latitude: -6.178306,
    longitude: 106.631889,
    radius_meter: 150,
    updated_at: now,
    updated_by: 'Admin Sistem PT SMSI',
  };
}

function buildSeedAbsensi(now: string): AbsensiRecord[] {
  const records: AbsensiRecord[] = [];
  const employees = [
    { id: 'kar-01', nama: 'Budi Santoso', lateOffsets: [] as number[] },
    { id: 'kar-02', nama: 'Rahmat Hidayat', lateOffsets: [-4] },
    { id: 'kar-03', nama: 'Dedi Kurniawan', lateOffsets: [-3, -1] },
    { id: 'kar-04', nama: 'Agus Prasetyo', lateOffsets: [-5, -3, -2] },
    { id: 'kar-05', nama: 'Siti Aminah', lateOffsets: [] as number[] },
  ];

  // Seed hari -5 sampai -1 (agar hari ini tanggal 0 kosong untuk testing 1-klik absen masuk)
  for (const offset of [-5, -4, -3, -2, -1]) {
    const tanggal = getRelativeDate(offset);
    for (const emp of employees) {
      const isLate = emp.lateOffsets.includes(offset);
      records.push({
        id: `abs-${emp.id}-${tanggal}`,
        tanggal,
        karyawan_id: emp.id,
        nama_karyawan: emp.nama,
        jam_masuk: isLate ? '08:28:15' : '07:52:10',
        jam_pulang: '17:08:40',
        lat_masuk: -6.178306,
        lng_masuk: 106.631889,
        jarak_masuk_meter: 18,
        lat_pulang: -6.178306,
        lng_pulang: 106.631889,
        jarak_pulang_meter: 22,
        mode_simulasi: false,
        status_masuk: isLate ? 'Terlambat' : 'Tepat Waktu',
        created_at: now,
      });
    }
  }
  // Tambahkan kehadiran tepat waktu hari ini untuk Budi Santoso & Siti Aminah sebagai contoh live di Dashboard Direktur
  const todayStr = getRelativeDate(0);
  records.unshift(
    {
      id: `abs-kar-01-${todayStr}`,
      tanggal: todayStr,
      karyawan_id: 'kar-01',
      nama_karyawan: 'Budi Santoso',
      jam_masuk: '07:48:20',
      lat_masuk: -6.178306,
      lng_masuk: 106.631889,
      jarak_masuk_meter: 14,
      status_masuk: 'Tepat Waktu',
      created_at: now,
    },
    {
      id: `abs-kar-05-${todayStr}`,
      tanggal: todayStr,
      karyawan_id: 'kar-05',
      nama_karyawan: 'Siti Aminah',
      jam_masuk: '07:55:04',
      lat_masuk: -6.178306,
      lng_masuk: 106.631889,
      jarak_masuk_meter: 9,
      status_masuk: 'Tepat Waktu',
      created_at: now,
    }
  );
  return records;
}

function buildSeedKinerja(now: string): KinerjaKaryawan[] {
  return [
    {
      karyawan_id: 'kar-01',
      skor_produktivitas: 94,
      skor_k3_nota: 92,
      catatan_penilai: 'Koordinasi lapangan & kelengkapan BA sangat baik',
      updated_at: now,
      updated_by: 'Admin Sistem PT SMSI',
    },
    {
      karyawan_id: 'kar-02',
      skor_produktivitas: 92,
      skor_k3_nota: 94,
      catatan_penilai: 'Penyelesaian SUTM cepat & patuh APD lengkap',
      updated_at: now,
      updated_by: 'Admin Sistem PT SMSI',
    },
    {
      karyawan_id: 'kar-03',
      skor_produktivitas: 84,
      skor_k3_nota: 82,
      catatan_penilai: 'Perlu peningkatan ketepatan waktu apel pagi',
      updated_at: now,
      updated_by: 'Admin Sistem PT SMSI',
    },
    {
      karyawan_id: 'kar-04',
      skor_produktivitas: 72,
      skor_k3_nota: 70,
      catatan_penilai: 'Perlu pembinaan kedisiplinan jam masuk & ketertiban nota BBM',
      updated_at: now,
      updated_by: 'Admin Sistem PT SMSI',
    },
    {
      karyawan_id: 'kar-05',
      skor_produktivitas: 90,
      skor_k3_nota: 95,
      catatan_penilai: 'Administrasi gudang dan arsip nota sangat rapi',
      updated_at: now,
      updated_by: 'Admin Sistem PT SMSI',
    },
  ];
}

export function loadDatabase(): DatabaseState {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const seed = createInitialSeed();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as DatabaseState;
  let dirty = false;

  if (!parsed.role_permissions) {
    parsed.role_permissions = structuredClone(DEFAULT_ROLE_PERMISSIONS);
    dirty = true;
  } else {
    for (const [rk, mods] of Object.entries(DEFAULT_ROLE_PERMISSIONS) as Array<[UserRole, string[]]>) {
      if (!parsed.role_permissions[rk]) {
        parsed.role_permissions[rk] = [...mods] as never;
        dirty = true;
      } else {
        const current = parsed.role_permissions[rk] as string[];
        const mapped = Array.from(
          new Set(
            current.map((m) =>
              m === 'makan_bbm' ? 'payroll' : m === 'laporan_laden' ? 'proyek' : m
            )
          )
        );
        if (mapped.length !== current.length || mapped.some((v, idx) => v !== current[idx])) {
          parsed.role_permissions[rk] = mapped as never;
          dirty = true;
        }
      }
    }
    parsed.role_permissions.admin_aplikasi = [...DEFAULT_ROLE_PERMISSIONS.admin_aplikasi];
    parsed.role_permissions.admin_kantor = [...DEFAULT_ROLE_PERMISSIONS.admin_kantor];
    parsed.role_permissions.direktur_utama = [...DEFAULT_ROLE_PERMISSIONS.direktur_utama];
  }

  const now = new Date().toISOString();

  if (!parsed.pengaturan_absensi) {
    parsed.pengaturan_absensi = buildDefaultPengaturanAbsensi(now);
    dirty = true;
  }
  if (!Array.isArray(parsed.absensi)) {
    parsed.absensi = buildSeedAbsensi(now);
    dirty = true;
  }
  if (!Array.isArray(parsed.kinerja_karyawan)) {
    parsed.kinerja_karyawan = buildSeedKinerja(now);
    dirty = true;
  }
  if (!Array.isArray(parsed.manifest_keberangkatan)) {
    parsed.manifest_keberangkatan = createInitialManifestKeberangkatan();
    dirty = true;
  }
  if (!Array.isArray(parsed.alat_dibawa)) {
    parsed.alat_dibawa = createInitialAlatDibawa();
    dirty = true;
  }

  const seedUsers = buildSeedUsers(now);
  for (const su of seedUsers) {
    const existing = parsed.users.find((u) => u.role === su.role || u.id === su.id);
    if (!existing) {
      parsed.users.push(su);
      dirty = true;
    } else {
      if (!existing.status_akun) {
        existing.status_akun = 'Aktif';
        dirty = true;
      }
      if (su.karyawan_id && !existing.karyawan_id) {
        existing.karyawan_id = su.karyawan_id;
        dirty = true;
      }
      if (
        existing.role === 'direktur_utama' &&
        (existing.nama_lengkap === 'Direktur Utama PT SMSI' || existing.nama_lengkap === 'Direktur Utama')
      ) {
        existing.nama_lengkap = 'Adib Setiawan';
        existing.jabatan = 'Direktur Utama';
        dirty = true;
      }
      if (existing.id.startsWith('usr-demo-') && !existing.password_plain) {
        const defaultDemoPass =
          existing.role === 'admin_aplikasi' || existing.role === 'admin_kantor' ? 'Admin2026!' : 'Smsi2026!';
        const creds = hashPassword(defaultDemoPass);
        existing.password_salt = creds.salt;
        existing.password_hash = creds.hash;
        existing.password_plain = defaultDemoPass;
        dirty = true;
      }
    }
  }

  for (const u of parsed.users) {
    if (!u.status_akun) {
      u.status_akun = 'Aktif';
      dirty = true;
    }
  }

  if (dirty) {
    saveDatabase(parsed);
  }
  return parsed;
}

export function saveDatabase(db: DatabaseState): void {
  ensureDirectories();
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

export function appendAuditLog(
  db: DatabaseState,
  user: { id: string; nama_lengkap: string; role: UserRole },
  aksi: AuditAction,
  modul: string,
  entitas_id: string,
  ringkasan: string,
  detail?: string
): AuditLog {
  const entry: AuditLog = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    waktu: new Date().toISOString(),
    user_id: user.id,
    user_name: user.nama_lengkap,
    user_role: user.role,
    aksi,
    modul,
    entitas_id,
    ringkasan,
    detail,
  };
  db.audit_logs.unshift(entry);
  if (db.audit_logs.length > 500) {
    db.audit_logs = db.audit_logs.slice(0, 500);
  }
  return entry;
}

export function recordCashFlow(
  db: DatabaseState,
  params: {
    tanggal: string;
    rekening_id: string;
    tipe: ArusKasTipe;
    kategori: string;
    nominal: number;
    keterangan: string;
    referensi_modul: string;
    referensi_id?: string;
    user: { id: string; nama_lengkap: string };
  }
): ArusKas {
  const rekening = db.rekening.find((r) => r.id === params.rekening_id);
  if (!rekening) {
    throw new Error('Rekening tidak ditemukan');
  }
  if (params.nominal <= 0 || !Number.isFinite(params.nominal)) {
    throw new Error('Nominal transaksi harus lebih dari 0');
  }
  if (params.tipe === 'MASUK') {
    rekening.saldo_berjalan += params.nominal;
  } else {
    rekening.saldo_berjalan -= params.nominal;
  }
  const trx: ArusKas = {
    id: `ak-${crypto.randomUUID().slice(0, 8)}`,
    tanggal: params.tanggal,
    rekening_id: rekening.id,
    nama_bank: rekening.nama_bank,
    tipe: params.tipe,
    kategori: params.kategori,
    nominal: params.nominal,
    keterangan: params.keterangan,
    referensi_modul: params.referensi_modul,
    referensi_id: params.referensi_id,
    created_by: params.user.id,
    created_by_name: params.user.nama_lengkap,
    created_at: new Date().toISOString(),
  };
  db.arus_kas.unshift(trx);
  return trx;
}
