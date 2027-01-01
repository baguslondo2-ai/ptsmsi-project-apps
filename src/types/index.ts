export type UserRole =
  | 'admin_aplikasi'
  | 'direktur_utama'
  | 'manager_teknik'
  | 'direktur_keuangan'
  | 'admin_kantor'
  | 'kepala_gudang'
  | 'staf_gudang'
  | 'staf_teknik'
  | 'mandor'
  | 'laden'
  | 'karyawan_lapangan'
  | 'driver';

export const ALL_ROLES: UserRole[] = [
  'admin_aplikasi',
  'direktur_utama',
  'manager_teknik',
  'direktur_keuangan',
  'admin_kantor',
  'kepala_gudang',
  'staf_gudang',
  'staf_teknik',
  'mandor',
  'laden',
  'karyawan_lapangan',
  'driver',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin_aplikasi: 'Admin Aplikasi',
  direktur_utama: 'Direktur Utama',
  manager_teknik: 'Manager Teknik',
  direktur_keuangan: 'Direktur Keuangan',
  admin_kantor: 'Admin Kantor',
  kepala_gudang: 'Kepala Gudang',
  staf_gudang: 'Staf Gudang',
  staf_teknik: 'Staf Teknik',
  mandor: 'Mandor',
  laden: 'Laden',
  karyawan_lapangan: 'Karyawan Lapangan',
  driver: 'Driver',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin_aplikasi: 'Super Admin · Kendali penuh, RBAC & input manual seluruh modul',
  direktur_utama: 'Executive Report View · Ringkasan & laporan read-only seluruh divisi',
  manager_teknik: 'Penambahan pekerjaan teknis, material PLN, laporan tim & armada',
  direktur_keuangan: 'Arus kas miliaran, realisasi dana, pengajuan alat & payroll',
  admin_kantor: 'Verifikasi & rekap laporan semua divisi, cetak PDF/Excel rapi',
  kepala_gudang: 'Keluar-masuk alat proyek, pengembalian & pengajuan alat baru',
  staf_gudang: 'Pemeliharaan fasilitas & pemantauan kondisi alat lapangan',
  staf_teknik: 'Pantau sub-pekerjaan, laporan Mandor, persiapan berangkat & rotasi tim',
  mandor: 'Input progres pekerjaan (0–100%), koordinasi tim & alat lapangan',
  laden: 'Laporan persiapan keberangkatan, material & alat yang dibawa ke lapangan',
  karyawan_lapangan: 'Absensi harian GPS, uang makan & slip gaji bulanan',
  driver: 'Monitoring 12 armada, oli/ban/crane H-7 & manifest keberangkatan',
};

export type OperationalRole = Exclude<UserRole, 'admin_aplikasi' | 'admin_kantor'>;

export const OPERATIONAL_ROLES: OperationalRole[] = [
  'direktur_utama',
  'manager_teknik',
  'direktur_keuangan',
  'kepala_gudang',
  'staf_gudang',
  'staf_teknik',
  'mandor',
  'laden',
  'karyawan_lapangan',
  'driver',
];

const LEGACY_ROLE_MAP: Record<string, UserRole> = {
  admin_aplikasi: 'admin_aplikasi',
  super_admin: 'admin_aplikasi',
  superadmin: 'admin_aplikasi',
  direktur_utama: 'direktur_utama',
  manager_teknik: 'manager_teknik',
  'manager teknik': 'manager_teknik',
  direktur_teknik: 'manager_teknik',
  'direktur teknik': 'manager_teknik',
  dirtek: 'manager_teknik',
  direktur_keuangan: 'direktur_keuangan',
  admin_kantor: 'admin_kantor',
  admin: 'admin_kantor',
  'admin kantor': 'admin_kantor',
  admin_office: 'admin_kantor',
  kepala_gudang: 'kepala_gudang',
  staf_gudang: 'staf_gudang',
  staf_teknik: 'staf_teknik',
  'staf teknik': 'staf_teknik',
  kepala_mandor: 'staf_teknik',
  'kepala mandor': 'staf_teknik',
  mandor: 'mandor',
  laden: 'laden',
  karyawan_lapangan: 'karyawan_lapangan',
  driver: 'driver',
  // Legacy mapping dari skema lama agar migrasi aman
  direktur: 'direktur_utama',
  admin_keuangan: 'direktur_keuangan',
  supervisor: 'staf_teknik',
  staff_gudang: 'staf_gudang',
  hrd: 'admin_kantor',
  karyawan: 'karyawan_lapangan',
};

export function normalizeRole(raw: unknown): UserRole {
  const key = String(raw || '').trim().toLowerCase();
  return LEGACY_ROLE_MAP[key] || 'karyawan_lapangan';
}

export function isSuperAdminRole(role: UserRole): boolean {
  return role === 'admin_aplikasi';
}

export function isExecutiveReportOnly(role: UserRole): boolean {
  return role === 'direktur_utama';
}

export function isOfficeOrSuperAdmin(role: UserRole): boolean {
  return role === 'admin_aplikasi' || role === 'admin_kantor';
}

export function isGlobalViewerRole(role: UserRole): boolean {
  return role === 'admin_aplikasi' || role === 'admin_kantor' || role === 'direktur_utama';
}

export function isFullAccessRole(role: UserRole): boolean {
  return role === 'admin_aplikasi';
}

export function canManageArmadaRole(
  primaryRole?: string | null,
  secondaryRole?: string | null,
  jabatan?: string | null
): boolean {
  const candidates = [primaryRole, secondaryRole, jabatan];
  for (const raw of candidates) {
    if (!raw) continue;
    const norm = String(raw).trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (
      norm === 'admin_aplikasi' ||
      norm === 'superadmin' ||
      norm === 'super_admin' ||
      norm === 'adminaplikasi' ||
      norm === 'manager_teknik' ||
      norm === 'managerteknik' ||
      norm === 'direktur_teknik' ||
      norm === 'direkturteknik' ||
      norm === 'dirtek' ||
      /admin_?aplikasi|super_?admin|manager_?teknik|direktur_?teknik/.test(norm)
    ) {
      return true;
    }
  }
  return false;
}

export function isDirectorRole(role: UserRole): boolean {
  return (
    role === 'direktur_utama' ||
    role === 'manager_teknik' ||
    role === 'direktur_keuangan'
  );
}

export function isFleetAlertRecipient(role: UserRole): boolean {
  return (
    role === 'admin_aplikasi' ||
    role === 'direktur_utama' ||
    role === 'direktur_keuangan' ||
    role === 'manager_teknik'
  );
}

export type DailyFieldRole = 'karyawan_lapangan' | 'mandor' | 'laden' | 'driver';

export const DAILY_FIELD_ROLES: DailyFieldRole[] = [
  'karyawan_lapangan',
  'mandor',
  'laden',
  'driver',
];

export const DAILY_FIELD_ROLE_LABELS: Record<DailyFieldRole, string> = {
  karyawan_lapangan: 'Karyawan Lapangan',
  mandor: 'Mandor',
  laden: 'Laden',
  driver: 'Driver',
};

export function isFieldWorkerRole(role: UserRole): role is DailyFieldRole {
  return (
    role === 'karyawan_lapangan' ||
    role === 'mandor' ||
    role === 'laden' ||
    role === 'driver'
  );
}

export function normalizeDailyFieldRole(raw: unknown): DailyFieldRole | undefined {
  const key = String(raw || '').trim().toLowerCase();
  if (
    key === 'karyawan_lapangan' ||
    key === 'mandor' ||
    key === 'laden' ||
    key === 'driver'
  ) {
    return key;
  }
  return undefined;
}

export type ModuleId =
  | 'dashboard'
  | 'proyek'
  | 'progres_pekerjaan'
  | 'persiapan_keberangkatan'
  | 'arus_kas'
  | 'pengeluaran'
  | 'material'
  | 'gudang_pengajuan'
  | 'rotasi_mandor'
  | 'driver_armada'
  | 'payroll'
  | 'piutang'
  | 'dashboard_karyawan'
  | 'kelola_pengguna'
  | 'pengaturan_absensi'
  | 'system_builder';

export type OperationalModuleId = Exclude<
  ModuleId,
  'kelola_pengguna' | 'pengaturan_absensi' | 'system_builder'
>;

export const OPERATIONAL_MODULES: OperationalModuleId[] = [
  'dashboard',
  'proyek',
  'progres_pekerjaan',
  'persiapan_keberangkatan',
  'arus_kas',
  'pengeluaran',
  'material',
  'gudang_pengajuan',
  'rotasi_mandor',
  'driver_armada',
  'payroll',
  'piutang',
  'dashboard_karyawan',
];

const ALL_DIVISION_MODULES: ModuleId[] = [
  'dashboard',
  'proyek',
  'progres_pekerjaan',
  'persiapan_keberangkatan',
  'arus_kas',
  'pengeluaran',
  'material',
  'gudang_pengajuan',
  'rotasi_mandor',
  'driver_armada',
  'payroll',
  'piutang',
  'kelola_pengguna',
  'pengaturan_absensi',
  'system_builder',
];

const EXECUTIVE_REPORT_MODULES: ModuleId[] = [
  'dashboard',
  'proyek',
  'progres_pekerjaan',
  'persiapan_keberangkatan',
  'arus_kas',
  'pengeluaran',
  'material',
  'gudang_pengajuan',
  'rotasi_mandor',
  'driver_armada',
  'payroll',
  'piutang',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, ModuleId[]> = {
  admin_aplikasi: [...ALL_DIVISION_MODULES],
  direktur_utama: [...EXECUTIVE_REPORT_MODULES],
  manager_teknik: [
    'dashboard',
    'proyek',
    'progres_pekerjaan',
    'persiapan_keberangkatan',
    'rotasi_mandor',
    'driver_armada',
    'material',
    'pengeluaran',
    'gudang_pengajuan',
  ],
  direktur_keuangan: [
    'dashboard',
    'proyek',
    'progres_pekerjaan',
    'arus_kas',
    'pengeluaran',
    'gudang_pengajuan',
    'payroll',
    'piutang',
    'driver_armada',
  ],
  admin_kantor: [...EXECUTIVE_REPORT_MODULES],
  kepala_gudang: [
    'material',
    'gudang_pengajuan',
    'driver_armada',
    'pengeluaran',
  ],
  staf_gudang: ['material', 'driver_armada'],
  staf_teknik: [
    'proyek',
    'progres_pekerjaan',
    'persiapan_keberangkatan',
    'rotasi_mandor',
    'pengeluaran',
    'payroll',
    'material',
  ],
  mandor: ['progres_pekerjaan', 'dashboard_karyawan'],
  laden: ['persiapan_keberangkatan', 'proyek', 'progres_pekerjaan', 'dashboard_karyawan'],
  karyawan_lapangan: ['dashboard_karyawan'],
  driver: ['driver_armada', 'gudang_pengajuan', 'payroll', 'dashboard_karyawan'],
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
  peran_hari_ini?: DailyFieldRole | 'admin_kantor';
  armada_aktif_id?: string;
  tanggal_armada_aktif?: string;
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

export type FleetCategory = 'Truk' | 'Pick Up' | 'LCGC' | 'Innova B' | 'Innova G' | 'Yaris';
export type CraneCondition = 'Normal' | 'Perlu Servis' | 'Kritis';
export type GpsStatus = 'Standby' | 'Dalam Perjalanan' | 'Tiba di Lokasi';

export interface Armada {
  id: string;
  kode_unit: string;
  code_unit?: string;
  nama_unit: string;
  jenis: 'Kendaraan Operasional' | 'Alat Kerja Jaringan';
  plat_nomor: string;
  pemegang: string;
  kondisi: 'Baik' | 'Perlu Servis' | 'Dalam Perbaikan';
  foto_url?: string;
  created_at: string;
  // Metadata monitoring 12 armada & umur pakai komponen
  kategori_armada?: FleetCategory;
  punya_crane?: boolean;
  tgl_ganti_oli_mesin?: string;
  tgl_ganti_oli_matic?: string;
  tgl_ganti_oli_gardan?: string;
  tgl_ganti_ban?: string;
  kondisi_crane?: CraneCondition;
  catatan_driver?: string;
  driver_aktif?: string;
  updated_driver_at?: string;
  // Live GPS tracking real-time
  lat?: number | null;
  lng?: number | null;
  kecepatan_kmh?: number | null;
  status_gps?: GpsStatus;
  last_gps_update?: string | null;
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
  peran_hari_ini?: DailyFieldRole;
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

// ===== NEW MULTI-DIVISION MODULES =====

export type ProyekStatus =
  | 'Menunggu Dirkeu'
  | 'Menunggu Dirut'
  | 'Diserahkan ke Lapangan'
  | 'Perlu Revisi'
  | 'Ditolak'
  | 'Berjalan'
  | 'Perencanaan'
  | 'Selesai'
  | 'Tertunda';

export type SumberKlien = 'PLN' | 'Perusahaan Swasta / Lainnya';

export interface SubPekerjaan {
  id: string;
  proyek_id: string;
  nama_sub: string;
  bobot_persen: number;
  progres_persen: number; // 0 - 100
  anggaran_alokasi: number;
  dana_terpakai: number;
  penanggung_jawab: string;
  mandor_nama?: string;
  karyawan_list?: string[];
  catatan_terakhir?: string;
  updated_at: string;
  updated_by?: string;
}

export type PemberiKerjaKategori =
  | 'PLN UP3 Pekalongan'
  | 'Key Point'
  | 'Pelanggan'
  | 'Al-Kautsar'
  | 'Jaya Terang Restu'
  | 'Lainnya';

export const PEMBERI_KERJA_LIST: PemberiKerjaKategori[] = [
  'PLN UP3 Pekalongan',
  'Key Point',
  'Pelanggan',
  'Al-Kautsar',
  'Jaya Terang Restu',
  'Lainnya',
];

export type PlnSubKategori = 'PB/PD' | 'HAR' | 'AI' | 'PFK' | 'Lainnya';

export const PLN_SUB_KATEGORI_LIST: PlnSubKategori[] = [
  'PB/PD',
  'HAR',
  'AI',
  'PFK',
  'Lainnya',
];

export type MaterialPlnStatus =
  | 'Tersedia'
  | 'Sudah Diambil'
  | 'Menunggu Reservasi'
  | 'Kurang';

export const MATERIAL_PLN_STATUS_LIST: MaterialPlnStatus[] = [
  'Tersedia',
  'Sudah Diambil',
  'Menunggu Reservasi',
  'Kurang',
];

export interface MaterialPlnRow {
  id: string;
  nama_material: string;
  jumlah: string;
  status_barang: MaterialPlnStatus;
}

export type ScanDocumentType = 'surat_jalan' | 'surat_reservasi' | 'daftar_material';

export interface Proyek {
  id: string;
  kode_proyek: string;
  nama_proyek: string;
  klien: string;
  sumber_klien?: SumberKlien;
  pemberi_kerja?: PemberiKerjaKategori | string;
  sub_kategori?: PlnSubKategori | string;
  nama_pelanggan?: string;
  jenis_pekerjaan?: string;
  file_spk?: string;
  file_spk_nama?: string;
  file_gambar_pekerjaan?: string;
  file_gambar_pekerjaan_nama?: string;
  file_reservasi?: string;
  file_reservasi_url?: string;
  file_reservasi_nama?: string;
  file_surat_jalan?: string;
  file_surat_jalan_url?: string;
  file_surat_jalan_nama?: string;
  file_daftar_material_url?: string;
  file_daftar_material_nama?: string;
  material_pln?: MaterialPlnRow[];
  skema_pembayaran?: string;
  lokasi: string;
  nilai_kontrak: number; // Skala Rp Miliar (0 untuk form teknis murni)
  estimasi_biaya_operasional?: number;
  dana_terpakai: number;
  progres_total_persen?: number;
  progres_persen?: number;
  catatan_progres_terakhir?: string;
  mandor_pelapor?: string;
  dikonfirmasi_selesai_at?: string;
  dikonfirmasi_selesai_by?: string;
  tanggal_mulai: string;
  target_selesai: string;
  status: ProyekStatus;
  sub_pekerjaan: SubPekerjaan[];
  catatan_dirtek?: string;
  approved_dirkeu_by?: string;
  approved_dirkeu_at?: string;
  catatan_dirkeu?: string;
  approved_dirut_by?: string;
  approved_dirut_at?: string;
  catatan_dirut?: string;
  mandor_ditugaskan?: string;
  karyawan_ditugaskan?: string[];
  distributed_by?: string;
  distributed_at?: string;
  dana_estimasi_dicairkan?: boolean;
  dana_estimasi_at?: string;
  dana_estimasi_ref_id?: string;
  dana_kontrak_masuk?: boolean;
  dana_kontrak_at?: string;
  dana_kontrak_ref_id?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export type PengajuanAlatStatus =
  | 'Menunggu Persetujuan'
  | 'Disetujui Keuangan'
  | 'Disetujui Direktur'
  | 'Perlu Revisi'
  | 'Dibeli'
  | 'Ditolak';

export interface PengajuanAlat {
  id: string;
  tanggal: string;
  kode_pengajuan: string;
  nama_alat: string;
  kategori: string;
  qty: number;
  satuan: string;
  estimasi_harga_satuan: number;
  total_estimasi: number;
  proyek_terkait: string;
  prioritas: 'Normal' | 'Mendesak' | 'Kritis';
  keterangan: string;
  status: PengajuanAlatStatus;
  diajukan_oleh: string;
  disetujui_oleh?: string;
  catatan_keuangan?: string;
  rekening_id?: string;
  created_at: string;
  updated_at: string;
}

export type KondisiFasilitas = 'Baik' | 'Perlu Perawatan' | 'Rusak';

export interface InventarisFasilitas {
  id: string;
  kode_inventaris: string;
  nama_item: string;
  kategori: 'Fasilitas Kantor' | 'Alat Kerja' | 'Gudang' | 'K3 & Safety' | 'Listrik & Genset';
  lokasi: string;
  jumlah: number;
  kondisi: KondisiFasilitas;
  jadwal_cek_berikutnya: string;
  terakhir_dicek: string;
  catatan: string;
  petugas: string;
  updated_at: string;
}

export interface AnggotaTimMandor {
  id: string;
  nama: string;
  email: string;
  keahlian: string;
  no_hp: string;
  profile_id?: string;
  is_mandor_aktif: boolean;
  peran_normal: DailyFieldRole;
  peran_hari_ini?: DailyFieldRole;
  tanggal_ditunjuk?: string;
}

export interface PenugasanHarianEntry {
  key: string;
  email: string;
  profile_id?: string;
  anggota_id?: string;
  nama: string;
  peran_hari_ini: DailyFieldRole;
  tanggal: string;
  updated_at: string;
  updated_by: string;
  source: 'admin_aplikasi' | 'staf_teknik' | 'admin_kantor' | 'direktur_utama' | 'self_assign' | 'mandor';
}

export interface FieldWorkerAssignment {
  key: string;
  profile_id?: string;
  anggota_id?: string;
  nama: string;
  email: string;
  keahlian: string;
  no_hp?: string;
  base_role: DailyFieldRole;
  peran_hari_ini: DailyFieldRole;
  tanggal?: string;
  updated_at?: string;
  updated_by?: string;
  source?: PenugasanHarianEntry['source'];
}

export interface RotasiMandorLog {
  id: string;
  tanggal: string;
  nama_tim: string;
  mandor_baru_nama: string;
  mandor_sebelumnya_nama: string;
  ditunjuk_oleh: string;
  catatan: string;
  created_at: string;
}

export interface RotasiMandorState {
  nama_tim: string;
  anggota: AnggotaTimMandor[];
  riwayat: RotasiMandorLog[];
  penugasan_harian?: Record<string, PenugasanHarianEntry>;
  updated_at: string;
}

export interface LaporanLaden {
  id: string;
  tanggal: string;
  waktu: string;
  proyek_id: string;
  nama_proyek: string;
  sub_pekerjaan_id: string;
  nama_sub: string;
  progres_persen: number;
  catatan: string;
  foto_url?: string;
  pelapor_nama: string;
  pelapor_role: UserRole;
  created_at: string;
}

export interface LogProgresPekerjaan {
  id: string;
  proyek_id: string;
  kode_proyek?: string;
  nama_proyek: string;
  tanggal: string;
  waktu: string;
  progres_persen: number;
  catatan: string;
  foto_url?: string;
  mandor_nama?: string;
  pelapor_nama: string;
  pelapor_role: UserRole;
  created_at: string;
}

export type ManifestStatus = 'Siap Berangkat' | 'Di Lapangan' | 'Kembali';

export interface ManifestKeberangkatan {
  id: string;
  tanggal: string;
  waktu_berangkat: string;
  armada_id: string;
  nama_armada: string;
  plat_nomor: string;
  driver_nama: string;
  mandor_nama: string;
  laden_list: string[];
  karyawan_list: string[];
  proyek_id?: string;
  tujuan_proyek: string;
  status: ManifestStatus;
  catatan: string;
  created_by: string;
  created_by_role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface PersiapanKeberangkatanItem {
  nama: string;
  qty: string;
  satuan?: string;
  tipe: 'material_proyek' | 'material_gudang' | 'alat_gudang';
  source_id?: string;
}

export interface PersiapanKeberangkatan {
  id: string;
  tanggal: string;
  waktu: string;
  proyek_id: string;
  nama_proyek: string;
  pemberi_kerja?: string;
  mandor_nama: string;
  driver_nama: string;
  laden_nama?: string;
  armada_id?: string;
  nama_armada: string;
  karyawan_list: string[];
  material_list: PersiapanKeberangkatanItem[];
  alat_list: PersiapanKeberangkatanItem[];
  catatan: string;
  pelapor_nama: string;
  pelapor_role: UserRole;
  created_at: string;
}

export type AlatDibawaKondisi = 'Baik' | 'Perlu Dicek' | 'Rusak' | 'Hilang';
export type AlatDibawaStatus = 'Menunggu Konfirmasi' | 'Keluar di Lapangan' | 'Dikembalikan';

export interface AlatDibawaItem {
  id: string;
  source_type?: 'inventaris' | 'material';
  source_id?: string;
  nama_alat: string;
  qty: number;
  satuan: string;
  kondisi_awal: AlatDibawaKondisi;
  kondisi_akhir?: AlatDibawaKondisi;
  catatan_kondisi?: string;
}

export interface AlatDibawaLog {
  id: string;
  tanggal: string;
  waktu: string;
  proyek_id?: string;
  nama_proyek: string;
  armada_nama: string;
  mandor_nama: string;
  pelapor_nama: string;
  pelapor_role: UserRole;
  items: AlatDibawaItem[];
  status: AlatDibawaStatus;
  catatan: string;
  stock_deducted?: boolean;
  stock_restored?: boolean;
  dikonfirmasi_oleh?: string;
  dikonfirmasi_at?: string;
  dikembalikan_oleh?: string;
  dikembalikan_at?: string;
  created_at: string;
  updated_at: string;
}

export type LogPemakaianStatus = 'Sedang Dipakai' | 'Selesai';

export interface LogPemakaianArmada {
  id: string;
  tanggal: string;
  jam_mulai: string;
  jam_selesai?: string;
  driver_id: string;
  driver_nama: string;
  armada_id: string;
  kode_unit: string;
  nama_armada: string;
  plat_nomor: string;
  status: LogPemakaianStatus;
  created_at: string;
  updated_at: string;
}

export type NotifikasiTipe =
  | 'ARMADA_H7'
  | 'CRANE_ALERT'
  | 'ARMADA_DIPAKAI'
  | 'PROGRES_LAPANGAN'
  | 'PROYEK_WORKFLOW'
  | 'SURAT_JALAN_SCAN'
  | 'PENGAJUAN_ALAT'
  | 'ROTASI_MANDOR'
  | 'MANIFEST_LAPANGAN'
  | 'ALAT_DIBAWA'
  | 'PERSIAPAN_KEBERANGKATAN';

export interface NotifikasiSistem {
  id: string;
  tipe: NotifikasiTipe;
  judul: string;
  pesan: string;
  severity: 'info' | 'warning' | 'critical';
  target_roles: UserRole[];
  referensi_id?: string;
  file_url?: string;
  file_nama?: string;
  is_read: boolean;
  created_at: string;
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
  // Data multi-divisi baru
  proyek: Proyek[];
  completed_jobs_archive?: Proyek[];
  pengajuan_alat: PengajuanAlat[];
  inventaris_fasilitas: InventarisFasilitas[];
  rotasi_mandor: RotasiMandorState;
  laporan_laden: LaporanLaden[];
  log_progres_pekerjaan?: LogProgresPekerjaan[];
  manifest_keberangkatan?: ManifestKeberangkatan[];
  persiapan_keberangkatan?: PersiapanKeberangkatan[];
  alat_dibawa?: AlatDibawaLog[];
  log_pemakaian_armada?: LogPemakaianArmada[];
  notifikasi: NotifikasiSistem[];
  pekerja_lapangan?: FieldWorkerAssignment[];
}
