export type UserRole =
  | 'direktur'
  | 'admin_keuangan'
  | 'supervisor'
  | 'staff_gudang'
  | 'hrd'
  | 'karyawan'
  | 'admin_aplikasi';

export const ROLE_LABELS: Record<UserRole, string> = {
  direktur: 'Direktur / Owner',
  admin_keuangan: 'Admin Keuangan',
  supervisor: 'Supervisor Lapangan',
  staff_gudang: 'Staff Gudang',
  hrd: 'HRD / Payroll',
  karyawan: 'Karyawan / Teknisi',
  admin_aplikasi: 'Admin Aplikasi',
};

export type OperationalRole = Exclude<UserRole, 'admin_aplikasi'>;

export const OPERATIONAL_ROLES: OperationalRole[] = [
  'direktur',
  'admin_keuangan',
  'supervisor',
  'staff_gudang',
  'hrd',
  'karyawan',
];

export type ModuleId =
  | 'dashboard'
  | 'arus_kas'
  | 'pengeluaran'
  | 'makan_bbm'
  | 'material'
  | 'armada'
  | 'payroll'
  | 'piutang'
  | 'dashboard_karyawan'
  | 'absensi_karyawan'
  | 'kelola_pengguna'
  | 'pengaturan_absensi';

export type OperationalModuleId = Exclude<ModuleId, 'kelola_pengguna' | 'pengaturan_absensi'>;

export const OPERATIONAL_MODULES: OperationalModuleId[] = [
  'dashboard',
  'arus_kas',
  'pengeluaran',
  'makan_bbm',
  'material',
  'armada',
  'payroll',
  'piutang',
  'dashboard_karyawan',
  'absensi_karyawan',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, ModuleId[]> = {
  direktur: [
    'dashboard',
    'arus_kas',
    'pengeluaran',
    'makan_bbm',
    'material',
    'armada',
    'payroll',
    'piutang',
    'absensi_karyawan',
  ],
  admin_keuangan: [
    'dashboard',
    'arus_kas',
    'pengeluaran',
    'makan_bbm',
    'armada',
    'payroll',
    'piutang',
  ],
  supervisor: ['pengeluaran', 'makan_bbm', 'material', 'armada'],
  staff_gudang: ['material', 'armada'],
  hrd: ['payroll', 'makan_bbm'],
  karyawan: ['dashboard_karyawan'],
  admin_aplikasi: [
    'dashboard',
    'arus_kas',
    'pengeluaran',
    'makan_bbm',
    'material',
    'armada',
    'payroll',
    'piutang',
    'absensi_karyawan',
    'kelola_pengguna',
    'pengaturan_absensi',
  ],
};

export const ROLE_PERMISSIONS = DEFAULT_ROLE_PERMISSIONS;

export type AccountStatus = 'Aktif' | 'Nonaktif' | 'Pending' | 'Ditolak';

export interface UserProfile {
  id: string;
  email: string;
  nama_lengkap: string;
  role: UserRole;
  jabatan: string;
  jabatan_diajukan?: string;
  status_akun: AccountStatus;
  karyawan_id?: string;
  foto_profil_url?: string;
  password_plain?: string;
  created_at: string;
}

export interface Rekening {
  id: string;
  nama_bank: string;
  nomor_rekening: string;
  saldo_awal: number;
  saldo_berjalan: number;
  created_at: string;
}

export type ArusKasTipe = 'MASUK' | 'KELUAR';

export interface ArusKas {
  id: string;
  tanggal: string;
  rekening_id: string;
  nama_bank?: string;
  tipe: ArusKasTipe;
  kategori: string;
  nominal: number;
  keterangan: string;
  referensi_modul: string;
  referensi_id?: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
}

export interface KategoriPengeluaran {
  id: string;
  nama: string;
  deskripsi: string;
  is_default: boolean;
}

export type PengeluaranStatus = 'Diajukan' | 'Disetujui' | 'Ditolak' | 'Dibayar';

export interface Pengeluaran {
  id: string;
  tanggal: string;
  kategori: string;
  uraian: string;
  lokasi_proyek: string;
  nominal: number;
  status: PengeluaranStatus;
  catatan_approval?: string;
  rekening_id?: string;
  foto_nota_url?: string;
  created_by: string;
  created_by_name: string;
  approved_by?: string;
  approved_by_name?: string;
  approved_at?: string;
  paid_at?: string;
  created_at: string;
}

export interface Karyawan {
  id: string;
  nik: string;
  nama: string;
  jabatan: string;
  divisi: string;
  no_hp: string;
  gaji_pokok: number;
  status_aktif: boolean;
  foto_profil_url?: string;
  created_at: string;
}

export type JenisMakanBbm = 'Uang Makan' | 'BBM' | 'Uang Makan & BBM';

export interface MakanBbm {
  id: string;
  tanggal: string;
  karyawan_id: string;
  nama_karyawan: string;
  jenis: JenisMakanBbm;
  nominal: number;
  lokasi_proyek: string;
  keterangan: string;
  foto_nota_url?: string;
  rekening_id?: string;
  status_bayar: 'Dicatat' | 'Dibayar';
  created_by: string;
  created_by_name?: string;
  created_at: string;
}

export interface Material {
  id: string;
  kode_material: string;
  nama_material: string;
  satuan: string;
  stok_saat_ini: number;
  stok_minimum: number;
  harga_satuan_terakhir: number;
  lokasi_gudang: string;
  foto_url?: string;
  updated_at: string;
}

export type MaterialTransaksiTipe = 'PEMBELIAN' | 'PEMAKAIAN' | 'PENJUALAN_SISA';

export interface MaterialTransaksi {
  id: string;
  tanggal: string;
  material_id: string;
  nama_material: string;
  satuan?: string;
  tipe: MaterialTransaksiTipe;
  qty: number;
  harga_satuan: number;
  total_nilai: number;
  proyek_jaringan: string;
  pembeli_supplier: string;
  rekening_id?: string;
  keterangan: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
}

export interface Armada {
  id: string;
  kode_unit: string;
  nama_unit: string;
  jenis: 'Kendaraan Operasional' | 'Alat Kerja Jaringan';
  plat_nomor: string;
  pemegang: string;
  kondisi: 'Baik' | 'Perlu Servis' | 'Dalam Perbaikan';
  foto_url?: string;
  created_at: string;
}

export interface ServisArmada {
  id: string;
  tanggal: string;
  armada_id: string;
  nama_unit: string;
  jenis_servis: string;
  bengkel_vendor: string;
  biaya: number;
  keterangan: string;
  foto_nota_url?: string;
  rekening_id?: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
}

export type PayrollStatus = 'Draft' | 'Disetujui' | 'Dibayar';

export interface Payroll {
  id: string;
  bulan: number;
  tahun: number;
  karyawan_id: string;
  nama_karyawan: string;
  jabatan: string;
  gaji_pokok: number;
  lembur: number;
  tunjangan: number;
  potongan: number;
  total_bersih: number;
  status: PayrollStatus;
  rekening_id?: string;
  dibayar_at?: string;
  created_by: string;
  created_at: string;
}

export type PiutangStatus = 'Belum Lunas' | 'Lunas Sebagian' | 'Lunas';

export interface Piutang {
  id: string;
  tanggal: string;
  nama_pihak: string;
  nomor_invoice: string;
  proyek: string;
  total_piutang: number;
  terbayar: number;
  sisa_piutang: number;
  jatuh_tempo: string;
  status: PiutangStatus;
  keterangan: string;
  created_by: string;
  created_at: string;
}

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'APPROVE'
  | 'REJECT'
  | 'PAY'
  | 'DELETE'
  | 'LOGIN';

export interface AuditLog {
  id: string;
  waktu: string;
  user_id: string;
  user_name: string;
  user_role: UserRole;
  aksi: AuditAction;
  modul: string;
  entitas_id: string;
  ringkasan: string;
  detail?: string;
}

export type AbsensiStatus =
  | 'Tepat Waktu'
  | 'Terlambat'
  | 'Hadir'
  | 'Izin'
  | 'Sakit'
  | 'Izin/Sakit';

export interface PengaturanAbsensi {
  jam_masuk: string;
  toleransi_terlambat_menit: number;
  jam_pulang: string;
  nama_lokasi: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  updated_at: string;
  updated_by?: string;
}

export interface AbsensiRecord {
  id: string;
  tanggal: string;
  karyawan_id: string;
  user_id?: string;
  nama_karyawan: string;
  divisi?: string;
  jam_masuk?: string;
  jam_pulang?: string;
  lat_masuk?: number;
  lng_masuk?: number;
  jarak_masuk_meter?: number;
  lat_pulang?: number;
  lng_pulang?: number;
  jarak_pulang_meter?: number;
  lokasi_masuk?: string;
  lokasi_pulang?: string;
  lokasi?: string;
  mode_simulasi?: boolean;
  status?: AbsensiStatus;
  status_masuk?: AbsensiStatus;
  catatan?: string;
  keterangan?: string;
  created_at: string;
}

export interface KinerjaKaryawan {
  karyawan_id: string;
  skor_produktivitas: number;
  skor_k3_nota: number;
  catatan_penilai?: string;
  updated_at: string;
  updated_by?: string;
}

export interface AppDataset {
  rekening: Rekening[];
  arus_kas: ArusKas[];
  kategori_pengeluaran: KategoriPengeluaran[];
  pengeluaran: Pengeluaran[];
  karyawan: Karyawan[];
  makan_bbm: MakanBbm[];
  material: Material[];
  material_transaksi: MaterialTransaksi[];
  armada: Armada[];
  servis_armada: ServisArmada[];
  payroll: Payroll[];
  piutang: Piutang[];
  audit_logs: AuditLog[];
  pengaturan_absensi?: PengaturanAbsensi;
  absensi: AbsensiRecord[];
  kinerja_karyawan: KinerjaKaryawan[];
  role_permissions?: Record<UserRole, ModuleId[]>;
  pending_user_count?: number;
}
